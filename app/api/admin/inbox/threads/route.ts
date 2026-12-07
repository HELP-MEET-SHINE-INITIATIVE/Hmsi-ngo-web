import { NextResponse } from 'next/server';
import { getAdminEmailFromCookie } from '../../../../../lib/adminSession';
import { hasSameOrigin } from '../../../../../lib/editorialAdmin';
import { getSupabaseAdmin } from '../../../../../lib/supabaseAdmin';
import { isUuid } from '../../../../../lib/volunteerAssignments';
export const runtime = 'nodejs';
const allowedStatuses = ['unread','open','replied','spam','archived'];
function fail(error: string, status = 400) { return NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } }); }
function guard(request: Request) { return getAdminEmailFromCookie(request.headers.get('cookie')); }
export async function GET(request: Request) {
  if (!guard(request)) return fail('Admin authentication required.', 401);
  const admin = getSupabaseAdmin(); if (!admin) return fail('The inbox database is not configured. Apply the inbox migration first.', 503);
  const url = new URL(request.url); const status = url.searchParams.get('status'); const channel = url.searchParams.get('channel'); const trust = url.searchParams.get('trust'); const search = url.searchParams.get('search')?.trim().slice(0, 100) || '';
  let query = admin.from('inbox_threads').select('id,thread_key,channel_type,trust_level,sender_name,sender_identifier,reply_destination,subject,status,last_message_at,created_at,inbox_messages(id,direction,sender_name,sender_identifier,body_text,external_message_id,admin_user_id,created_at),inbox_delivery_logs(id,message_id,channel_type,destination,status,response_code,error_message,attempt_count,created_at)').order('last_message_at', { ascending: false }).limit(100);
  if (status && allowedStatuses.includes(status)) query = query.eq('status', status);
  if (channel && ['open_webhook','email','web_form','whatsapp','social','custom'].includes(channel)) query = query.eq('channel_type', channel);
  if (trust && ['verified_partner','standard','unverified_external'].includes(trust)) query = query.eq('trust_level', trust);
  if (search) query = query.or(`sender_name.ilike.%${search}%,sender_identifier.ilike.%${search}%,subject.ilike.%${search}%`);
  const result = await query;
  if (result.error) return fail('Inbox threads are temporarily unavailable.', 503);
  return NextResponse.json({ threads: result.data || [] }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
}
export async function PATCH(request: Request) {
  const actor = guard(request); if (!actor) return fail('Admin authentication required.', 401); if (!hasSameOrigin(request)) return fail('Cross-site inbox changes are not allowed.', 403);
  const admin = getSupabaseAdmin(); if (!admin) return fail('The inbox database is not configured.', 503);
  const body = await request.json().catch(() => ({})); const id = typeof body.id === 'string' ? body.id.trim() : ''; const status = typeof body.status === 'string' ? body.status : '';
  if (!id || !allowedStatuses.includes(status)) return fail('A thread and valid status are required.');
  const result = await admin.from('inbox_threads').update({ status }).eq('id', id).select('id,status').maybeSingle();
  if (result.error || !result.data) return fail('The inbox thread could not be updated.', result.error ? 503 : 404);
  return NextResponse.json({ thread: result.data, actor });
}

export async function DELETE(request: Request) {
  const actor = guard(request); if (!actor) return fail('Admin authentication required.', 401); if (!hasSameOrigin(request)) return fail('Cross-site inbox changes are not allowed.', 403);
  const admin = getSupabaseAdmin(); if (!admin) return fail('The inbox database is not configured.', 503);
  const body = await request.json().catch(() => ({})); const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (!isUuid(id)) return fail('A valid inbox thread is required.');
  const result = await admin.from('inbox_threads').delete().eq('id', id).select('id').maybeSingle();
  if (result.error) { console.error('[Inbox] Failed to permanently delete thread:', result.error.message); return fail('The inbox thread could not be permanently deleted.', 503); }
  if (!result.data) return fail('Inbox thread not found.', 404);
  return NextResponse.json({ deleted: true, id, actor, message: 'Inbox thread permanently deleted.' });
}
