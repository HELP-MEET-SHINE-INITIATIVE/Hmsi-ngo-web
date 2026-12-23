import { NextResponse } from 'next/server';
import { getAdminEmailFromCookie } from '../../../../../lib/adminSession';
import { hasSameOrigin } from '../../../../../lib/editorialAdmin';
import { getSupabaseAdmin } from '../../../../../lib/supabaseAdmin';
import { blockApprovedContact, syncApprovedContact } from '../../../../../lib/approvedContacts';

export const runtime = 'nodejs';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!getAdminEmailFromCookie(request.headers.get('cookie'))) return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401, headers: NO_STORE });
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'Cross-site worker updates are not allowed.' }, { status: 403, headers: NO_STORE });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 503, headers: NO_STORE });

  try {
    const { id } = await params;
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400, headers: NO_STORE });
    const status = String((body as { status?: unknown }).status || '');
    if (!['active', 'inactive'].includes(status)) return NextResponse.json({ error: 'Invalid worker access status.' }, { status: 400, headers: NO_STORE });

    const { data, error } = await admin.from('workers').update({ status }).eq('id', id).select('id,name,email,phone,role,status,created_at').maybeSingle();
    if (error) {
      console.error('[Admin] Failed to update worker:', error);
      return NextResponse.json({ error: 'We could not update this worker.' }, { status: 500, headers: NO_STORE });
    }
    if (!data) return NextResponse.json({ error: 'Worker record was not found.' }, { status: 404, headers: NO_STORE });

    if (status === 'active') {
      await syncApprovedContact(admin, { role: 'worker', sourceId: data.id, name: data.name, email: data.email });
    } else {
      await blockApprovedContact(admin, 'worker', data.email);
    }

    return NextResponse.json({ worker: data }, { headers: NO_STORE });
  } catch (error) {
    console.error('[Admin] Failed to update worker:', error);
    return NextResponse.json({ error: 'We could not update this worker.' }, { status: 500, headers: NO_STORE });
  }
}
