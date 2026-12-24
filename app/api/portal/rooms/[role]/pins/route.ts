import { NextResponse } from 'next/server';
import { authorizeRoleRoom, recordRoomAudit, ROOM_PIN_LIMIT } from '../../../../../../lib/roleRooms';
import { getSupabaseAdmin } from '../../../../../../lib/supabaseAdmin';

export const runtime = 'nodejs';
const NO_STORE = { 'Cache-Control': 'no-store' };
function error(message: string, status = 400) { return NextResponse.json({ error: message }, { status, headers: NO_STORE }); }

/** Administrators pin or unpin announcements in their room. Portal users cannot pin. */
export async function PATCH(request: Request, { params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  const access = await authorizeRoleRoom(request, role);
  if ('error' in access) return access.error;
  if (!access.isAdmin) return error('Only HMSI administrators can pin room announcements.', 403);
  const body = await request.json().catch(() => ({}));
  const messageId = typeof body.messageId === 'string' ? body.messageId.trim() : '';
  if (!messageId || typeof body.pinned !== 'boolean') return error('Choose a message and whether to pin it.');
  const admin = getSupabaseAdmin();
  if (!admin) return error('Room service is unavailable.', 503);

  if (body.pinned) {
    const pinnedNow = await admin.from('role_room_messages').select('id', { count: 'exact', head: true }).eq('room_role', access.role).not('pinned_at', 'is', null);
    if (pinnedNow.error) return error('Pinned notices are unavailable. Run supabase/role_room_threads_patch.sql in the Supabase SQL Editor.', 503);
    if ((pinnedNow.count ?? 0) >= ROOM_PIN_LIMIT) return error(`Unpin a notice first. A room can show up to ${ROOM_PIN_LIMIT} pinned notices.`, 409);
  }

  const update = body.pinned
    ? { pinned_at: new Date().toISOString(), pinned_by: access.adminEmail }
    : { pinned_at: null, pinned_by: null };
  const updated = await admin.from('role_room_messages').update(update).eq('id', messageId).eq('room_role', access.role).select('id').maybeSingle();
  if (updated.error) return error('The notice could not be updated.', 503);
  if (!updated.data) return error('This message is no longer in the room.', 404);
  await recordRoomAudit(admin, { room: access.role, action: body.pinned ? 'notice_pinned' : 'notice_unpinned', actorEmail: access.adminEmail || 'unknown', messageId });
  return NextResponse.json({ pinned: body.pinned }, { headers: NO_STORE });
}
