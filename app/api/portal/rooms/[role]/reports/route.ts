import { NextResponse } from 'next/server';
import { authorizeRoleRoom } from '../../../../../../lib/roleRooms';
import { getSupabaseAdmin } from '../../../../../../lib/supabaseAdmin';

export const runtime = 'nodejs';
function error(message: string, status = 400) { return NextResponse.json({ error: message }, { status }); }

/** The reporter's own reports and their outcomes. Reviewer identities and the reported person are not returned. */
export async function GET(request: Request, { params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  const access = await authorizeRoleRoom(request, role);
  if ('error' in access) return access.error;
  if (access.isAdmin) return NextResponse.json({ reports: [] }, { headers: { 'Cache-Control': 'no-store' } });
  const admin = getSupabaseAdmin();
  if (!admin) return error('Room service is unavailable.', 503);
  const result = await admin.from('role_room_message_reports').select('id,status,reason,created_at,reviewed_at').eq('room_role', access.role).eq('reporter_auth_user_id', access.identity.authUserId).order('created_at', { ascending: false }).limit(20);
  if (result.error) return error('Your reports are unavailable.', 503);
  return NextResponse.json({ reports: result.data || [] }, { headers: { 'Cache-Control': 'no-store' } });
}

/** Report a message in the reporter's own room to HMSI administrators. */
export async function POST(request: Request, { params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  const access = await authorizeRoleRoom(request, role);
  if ('error' in access) return access.error;
  if (access.isAdmin) return error('Administrators moderate room messages from the admin dashboard.', 403);
  const body = await request.json().catch(() => ({}));
  const messageId = typeof body.messageId === 'string' ? body.messageId.trim() : '';
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (!messageId) return error('Choose a message to report.');
  if (reason.length < 3 || reason.length > 500) return error('Say what is wrong with this message in 3 to 500 characters.');
  const admin = getSupabaseAdmin();
  if (!admin) return error('Room service is unavailable.', 503);
  const message = await admin.from('role_room_messages').select('id,room_role,author_auth_user_id,author_name,content,created_at').eq('id', messageId).eq('room_role', access.role).maybeSingle();
  if (message.error || !message.data) return error('This message is no longer in the room.', 404);
  const saved = await admin.from('role_room_message_reports').insert({
    message_id: message.data.id,
    room_role: message.data.room_role,
    message_author_auth_user_id: message.data.author_auth_user_id,
    message_author_name: message.data.author_name,
    message_content: message.data.content,
    message_created_at: message.data.created_at,
    reporter_auth_user_id: access.identity.authUserId,
    reporter_name: access.identity.name,
    reason,
  });
  if (saved.error?.code === '23505') return NextResponse.json({ reported: true });
  if (saved.error) {
    console.error('[Room reports] Failed to save a report:', saved.error.message);
    return error('Reports cannot be received right now. Please contact an HMSI administrator.', 503);
  }
  return NextResponse.json({ reported: true }, { status: 201 });
}
