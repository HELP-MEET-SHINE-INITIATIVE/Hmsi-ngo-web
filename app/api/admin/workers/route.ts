import { NextResponse } from 'next/server';
import { getAdminEmailFromCookie } from '../../../../lib/adminSession';
import { hasSameOrigin } from '../../../../lib/editorialAdmin';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import { syncApprovedContact } from '../../../../lib/approvedContacts';

export const runtime = 'nodejs';
const NO_STORE = { 'Cache-Control': 'no-store' };
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isAdmin(request: Request) {
  return Boolean(getAdminEmailFromCookie(request.headers.get('cookie')));
}

export async function GET(request: Request) {
  if (!isAdmin(request)) return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401, headers: NO_STORE });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 503, headers: NO_STORE });

  const { data, error } = await admin.from('workers').select('id,name,email,phone,location,role,status,onboarding_status,created_at').eq('status', 'active').is('removal_requested_at', null).order('name');
  if (error) return NextResponse.json({ error: 'Workers are temporarily unavailable.' }, { status: 503, headers: NO_STORE });
  return NextResponse.json({ workers: data || [] }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  if (!isAdmin(request)) return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401, headers: NO_STORE });
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'Cross-site worker updates are not allowed.' }, { status: 403, headers: NO_STORE });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 503, headers: NO_STORE });

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400, headers: NO_STORE });
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const phone = String(body.phone || '').trim();
    const location = String(body.location || '').trim().slice(0, 160) || null;
    if (!name || !email || !phone) return NextResponse.json({ error: 'Name, email, and phone are required.' }, { status: 400, headers: NO_STORE });
    if (!EMAIL_PATTERN.test(email) || email.length > 254) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400, headers: NO_STORE });

    const { data, error } = await admin.from('workers').insert({ name, email, phone, location, role: 'worker', status: 'active' }).select('id,name,email,phone,location,role,status,onboarding_status,created_at').single();
    if (error) {
      if ((error as { code?: string }).code === '23505') {
        return NextResponse.json({ error: 'A worker with this email address already exists.' }, { status: 409, headers: NO_STORE });
      }
      throw error;
    }
    await syncApprovedContact(admin, { role: 'worker', sourceId: data.id, name: data.name, email: data.email, approvedAt: data.created_at });
    return NextResponse.json({ worker: data }, { status: 201, headers: NO_STORE });
  } catch (error) {
    console.error('[Admin] Failed to create worker:', error);
    return NextResponse.json({ error: 'We could not add this worker.' }, { status: 500, headers: NO_STORE });
  }
}
