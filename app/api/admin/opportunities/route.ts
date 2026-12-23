import { NextResponse } from 'next/server';
import { getAdminEmailFromCookie } from '../../../../lib/adminSession';
import { recordAdminAction } from '../../../../lib/adminAudit';
import { hasSameOrigin } from '../../../../lib/editorialAdmin';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';

export const runtime = 'nodejs';
const NO_STORE = { 'Cache-Control': 'no-store' };

function isSafeImageUrl(value: string) {
  if (!value) return true;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const adminEmail = getAdminEmailFromCookie(request.headers.get('cookie'));
  if (!adminEmail) return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401, headers: NO_STORE });
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'Cross-site opportunity updates are not allowed.' }, { status: 403, headers: NO_STORE });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 503, headers: NO_STORE });

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400, headers: NO_STORE });
    const title = String(body.title || '').trim();
    const description = String(body.description || '').trim();
    const audience = String(body.audience || '').trim().toLowerCase();
    const location = String(body.location || '').trim();
    const imageUrl = String(body.image_url || '').trim();
    const imagePath = String(body.image_path || '').trim();
    const startsAt = String(body.startsAt || '').trim();
    const endsAt = String(body.endsAt || '').trim();
    const status = String(body.status || 'open').trim().toLowerCase();
    const category = String(body.category || 'general').trim().toLowerCase();
    const eligibilityNote = String(body.eligibility_note || '').trim();
    const requiresHmsiCertificate = body.requires_hmsi_certificate === true;
    const memberVisible = body.member_visible === true;
    const workMode = String(body.work_mode || 'on_site').trim().toLowerCase();
    if (!title || title.length > 200 || !description || description.length > 10000) return NextResponse.json({ error: 'Title and description are required.' }, { status: 400, headers: NO_STORE });
    if (!['volunteer', 'worker', 'both'].includes(audience)) return NextResponse.json({ error: 'Choose volunteer, worker, or both.' }, { status: 400, headers: NO_STORE });
    if (!location || !startsAt || Number.isNaN(Date.parse(startsAt))) return NextResponse.json({ error: 'A valid location and start date are required.' }, { status: 400, headers: NO_STORE });
    if (endsAt && Number.isNaN(Date.parse(endsAt))) return NextResponse.json({ error: 'End date is invalid.' }, { status: 400, headers: NO_STORE });
    if (!['draft', 'open', 'closed'].includes(status)) return NextResponse.json({ error: 'Invalid opportunity status.' }, { status: 400, headers: NO_STORE });
    if (!['general', 'core_studies', 'leadership'].includes(category)) return NextResponse.json({ error: 'Choose general, core studies, or leadership.' }, { status: 400, headers: NO_STORE });
    if (!['remote', 'hybrid', 'on_site'].includes(workMode)) return NextResponse.json({ error: 'Choose remote, hybrid, or on-site work mode.' }, { status: 400, headers: NO_STORE });
    if (eligibilityNote.length > 3000) return NextResponse.json({ error: 'Eligibility guidance is too long.' }, { status: 400, headers: NO_STORE });
    if (category === 'leadership' && (!memberVisible || !requiresHmsiCertificate || !eligibilityNote)) return NextResponse.json({ error: 'Leadership pathways must be member-visible, certificate-aware, and include eligibility guidance.' }, { status: 400, headers: NO_STORE });
    if (imageUrl.length > 1000 || !isSafeImageUrl(imageUrl)) return NextResponse.json({ error: 'Enter a valid image URL (https, http, or a site-relative path).' }, { status: 400, headers: NO_STORE });
    if (imagePath && !imagePath.startsWith('publisher-images/')) return NextResponse.json({ error: 'The uploaded opportunity image reference is invalid.' }, { status: 400, headers: NO_STORE });

    const { data, error } = await admin
      .from('opportunities')
      .insert({ title, description, audience, location, image_url: imageUrl || null, image_path: imagePath || null, starts_at: new Date(startsAt).toISOString(), ends_at: endsAt ? new Date(endsAt).toISOString() : null, status, category, eligibility_note: eligibilityNote || null, requires_hmsi_certificate: requiresHmsiCertificate, member_visible: memberVisible, work_mode: workMode, created_by: adminEmail })
      .select('id,title,description,audience,location,image_url,image_path,starts_at,ends_at,status,category,eligibility_note,requires_hmsi_certificate,member_visible,work_mode,created_at')
      .single();
    if (error) throw error;
    await recordAdminAction(admin, {
      actorEmail: adminEmail,
      entityType: 'opportunity',
      entityId: data.id,
      action: 'created',
      nextStatus: status,
      metadata: { audience, workMode, category },
    });
    return NextResponse.json({ opportunity: data }, { status: 201, headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown database error';
    console.error('[Admin] Failed to create opportunity:', message);
    return NextResponse.json({ error: 'We could not create the opportunity right now.' }, { status: 500, headers: NO_STORE });
  }
}
