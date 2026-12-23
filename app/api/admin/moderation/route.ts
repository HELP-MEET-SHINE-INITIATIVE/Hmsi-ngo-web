import { NextResponse } from 'next/server';
import { getAdminEmailFromCookie } from '../../../../lib/adminSession';
import { hasSameOrigin } from '../../../../lib/editorialAdmin';
import { isRoomRole } from '../../../../lib/roleRooms';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';

export const runtime = 'nodejs';
const SETUP_HINT = 'Run supabase/role_room_moderation_patch.sql in the Supabase SQL Editor.';
function error(message: string, status = 400) { return NextResponse.json({ error: message }, { status }); }

/** Recent messages in one role room, plus every report waiting for review. */
export async function GET(request: Request) {
  if (!getAdminEmailFromCookie(request.headers.get('cookie'))) return error('Admin authentication required.', 401);
  const room = new URL(request.url).searchParams.get('room') || 'worker';
  if (!isRoomRole(room)) return error('Room not found.', 404);
  const admin = getSupabaseAdmin();
  if (!admin) return error('Supabase is not configured on the server.', 503);
  const [messages, reports] = await Promise.all([
    admin.from('role_room_messages').select('id,room_role,author_name,content,created_at').eq('room_role', room).order('created_at', { ascending: false }).limit(100),
    admin.from('role_room_message_reports').select('id,message_id,room_role,message_author_name,message_content,message_created_at,reporter_name,reason,created_at').eq('status', 'pending').order('created_at', { ascending: false }).limit(200),
  ]);
  if (messages.error) return error('Room messages are unavailable. Run supabase/retention_role_rooms_patch.sql in the Supabase SQL Editor.', 503);
  return NextResponse.json({ room, messages: messages.data || [], reports: reports.data || [], setupWarning: reports.error ? `Reports and message removal are not available yet. ${SETUP_HINT}` : null }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(request: Request) {
  const adminEmail = getAdminEmailFromCookie(request.headers.get('cookie'));
  if (!adminEmail) return error('Admin authentication required.', 401);
  if (!hasSameOrigin(request)) return error('Cross-site moderation is not allowed.', 403);
  const admin = getSupabaseAdmin();
  if (!admin) return error('Supabase is not configured on the server.', 503);
  const body = await request.json().catch(() => ({}));
  const review = { reviewed_by: adminEmail, reviewed_at: new Date().toISOString() };

  if (body.action === 'dismiss_report') {
    const reportId = typeof body.reportId === 'string' ? body.reportId.trim() : '';
    if (!reportId) return error('A report is required.');
    const dismissed = await admin.from('role_room_message_reports').update({ status: 'dismissed', ...review }).eq('id', reportId).eq('status', 'pending').select('id');
    if (dismissed.error) return error('The report could not be updated.', 503);
    if (!dismissed.data?.length) return error('This report has already been reviewed.', 409);
    return NextResponse.json({ dismissed: true });
  }

  if (body.action === 'remove_message') {
    const messageId = typeof body.messageId === 'string' ? body.messageId.trim() : '';
    if (!messageId) return error('A message is required.');
    const message = await admin.from('role_room_messages').select('id,room_role,author_auth_user_id,author_name,content,created_at').eq('id', messageId).maybeSingle();
    if (message.error) return error('The message could not be loaded.', 503);

    // Save the record first, so a message is never deleted without one.
    const closed = await admin.from('role_room_message_reports').update({ status: 'removed', ...review }).eq('message_id', messageId).select('id');
    if (closed.error) return error(`The message was not removed because the removal could not be recorded. ${SETUP_HINT}`, 503);
    if (!message.data) return closed.data?.length ? NextResponse.json({ removed: true }) : error('This message has already been removed.', 404);
    if (!closed.data?.length) {
      const recorded = await admin.from('role_room_message_reports').insert({
        message_id: message.data.id,
        room_role: message.data.room_role,
        message_author_auth_user_id: message.data.author_auth_user_id,
        message_author_name: message.data.author_name,
        message_content: message.data.content,
        message_created_at: message.data.created_at,
        reporter_name: 'HMSI Admin',
        reason: 'Removed by an administrator.',
        status: 'removed',
        ...review,
      });
      if (recorded.error) return error('The message was not removed because the removal could not be recorded.', 503);
    }

    const deleted = await admin.from('role_room_messages').delete().eq('id', messageId);
    if (deleted.error) return error('The message could not be removed. Please try again.', 503);
    return NextResponse.json({ removed: true });
  }

  return error('Unsupported moderation action.');
}
