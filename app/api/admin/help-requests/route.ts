import { NextResponse } from 'next/server';
import { getAdminEmailFromCookie } from '../../../../lib/adminSession';
import { hasSameOrigin } from '../../../../lib/editorialAdmin';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STATUSES = new Set(['reviewing', 'referred', 'resolved', 'closed']);
const TRANSITIONS: Record<string, Set<string>> = {
  submitted: new Set(['reviewing', 'closed']),
  reviewing: new Set(['referred', 'resolved', 'closed']),
  referred: new Set(['reviewing', 'resolved', 'closed']),
  resolved: new Set(['closed']),
  closed: new Set(),
};

export async function GET(request: Request) {
  if (!getAdminEmailFromCookie(request.headers.get('cookie'))) return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 503 });
  const status = new URL(request.url).searchParams.get('status') || 'open';
  let query = admin.from('private_help_requests').select('id,reference_code,requester_name,contact_email,contact_phone,preferred_contact,safe_to_leave_message,location,category,request_summary,proof_image_path,public_image_path,public_photo_consent,public_media_status,linked_fundraiser_id,campaign_draft_created_by,campaign_draft_created_at,campaign_published_by,campaign_published_at,triage_status,triage_owner,reviewed_by,reviewed_at,created_at,updated_at').order('created_at', { ascending: false }).limit(100);
  if (status === 'open') query = query.in('triage_status', ['submitted', 'reviewing', 'referred']);
  else if (status === 'closed') query = query.in('triage_status', ['resolved', 'closed']);
  else return NextResponse.json({ error: 'Choose an available triage view.' }, { status: 400 });
  const result = await query;
  if (result.error) return NextResponse.json({ error: 'Private help requests are unavailable. Confirm the private_help_requests migration is applied.' }, { status: 503 });
  const requests = await Promise.all((result.data || []).map(async (item) => {
    const storage = admin.storage.from('hmsi-private-help-evidence');
    const [proof, publicCandidate] = await Promise.all([
      item.proof_image_path ? storage.createSignedUrl(item.proof_image_path, 5 * 60) : Promise.resolve({ data: null, error: null }),
      item.public_image_path ? storage.createSignedUrl(item.public_image_path, 5 * 60) : Promise.resolve({ data: null, error: null }),
    ]);
    return {
      ...item,
      proof_image_path: undefined,
      public_image_path: undefined,
      proof_photo_review_url: proof.data?.signedUrl || null,
      public_photo_review_url: publicCandidate.data?.signedUrl || null,
    };
  }));
  return NextResponse.json({ requests }, { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
}

export async function PATCH(request: Request) {
  const adminEmail = getAdminEmailFromCookie(request.headers.get('cookie'));
  if (!adminEmail) return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'This request could not be accepted.' }, { status: 403 });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 503 });
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'A valid JSON payload is required.' }, { status: 400 }); }
  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Choose a valid support request.' }, { status: 400 });
  if (body.action === 'public_photo_review') {
    const decision = body.decision === 'approved_for_campaign' ? 'approved_for_campaign' : body.decision === 'rejected' ? 'rejected' : '';
    if (!decision) return NextResponse.json({ error: 'Choose approve or reject for this public-photo request.' }, { status: 400 });
    const candidate = await admin.from('private_help_requests').select('id,public_image_path,public_photo_consent,public_media_status').eq('id', id).maybeSingle();
    if (candidate.error) return NextResponse.json({ error: 'The photo review could not be loaded.' }, { status: 503 });
    if (!candidate.data) return NextResponse.json({ error: 'Support request not found.' }, { status: 404 });
    if (!candidate.data.public_image_path || !candidate.data.public_photo_consent || candidate.data.public_media_status !== 'pending_review') return NextResponse.json({ error: 'There is no consented public-photo submission awaiting review.' }, { status: 409 });
    const now = new Date().toISOString();
    const reviewed = await admin.from('private_help_requests').update({ public_media_status: decision, reviewed_by: adminEmail, reviewed_at: now, updated_at: now }).eq('id', id).eq('public_media_status', 'pending_review').select('id,reference_code,public_media_status,reviewed_by,reviewed_at').maybeSingle();
    if (reviewed.error) return NextResponse.json({ error: 'The public-photo decision could not be saved.' }, { status: 503 });
    if (!reviewed.data) return NextResponse.json({ error: 'This photo changed while you were reviewing it. Reload and try again.' }, { status: 409 });
    return NextResponse.json({ request: reviewed.data }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const status = typeof body.status === 'string' ? body.status.trim() : '';
  if (!STATUSES.has(status)) return NextResponse.json({ error: 'Choose a valid triage action.' }, { status: 400 });
  const current = await admin.from('private_help_requests').select('id,triage_status').eq('id', id).maybeSingle();
  if (current.error) return NextResponse.json({ error: 'The support request could not be loaded.' }, { status: 503 });
  if (!current.data) return NextResponse.json({ error: 'Support request not found.' }, { status: 404 });
  if (!TRANSITIONS[current.data.triage_status]?.has(status)) return NextResponse.json({ error: 'That triage transition is not allowed.' }, { status: 409 });
  const now = new Date().toISOString();
  const updated = await admin.from('private_help_requests').update({ triage_status: status, reviewed_by: adminEmail, reviewed_at: now, updated_at: now }).eq('id', id).eq('triage_status', current.data.triage_status).select('id,reference_code,triage_status,reviewed_by,reviewed_at,updated_at').maybeSingle();
  if (updated.error) return NextResponse.json({ error: 'The triage update could not be saved.' }, { status: 503 });
  if (!updated.data) return NextResponse.json({ error: 'This request changed while you were reviewing it. Reload and try again.' }, { status: 409 });
  return NextResponse.json({ request: updated.data }, { headers: { 'Cache-Control': 'no-store' } });
}
