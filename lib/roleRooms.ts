import { NextResponse } from 'next/server';
import { getAdminEmailFromCookie } from './adminSession';
import { getPortalIdentity, type PortalIdentity, type PortalRole } from './portalAuth';
import { ADMIN_ROOM_ACCESS_HEADER, ADMIN_ROOM_ACCESS_VALUE } from './roomAccess';

export const ROOM_ROLES: PortalRole[] = ['worker', 'volunteer', 'member'];
export const ROOM_MESSAGE_LIMIT = 2000;
/** Administrators sign in without a Supabase Auth account, so their room posts use the nil UUID as author. */
export const ADMIN_ROOM_AUTHOR_ID = '00000000-0000-0000-0000-000000000000';

export type RoleRoomIdentity = Pick<PortalIdentity, 'authUserId' | 'name'>;
export type RoleRoomAccess = {
  role: PortalRole;
  isAdmin: boolean;
  identity: RoleRoomIdentity;
  adminEmail?: string;
};

export function isRoomRole(value: unknown): value is PortalRole { return ROOM_ROLES.includes(value as PortalRole); }

export async function authorizeRoleRoom(request: Request, rawRole: string, options?: { allowCached?: boolean }): Promise<RoleRoomAccess | { error: NextResponse }> {
  if (!isRoomRole(rawRole)) return { error: NextResponse.json({ error: 'Room not found.' }, { status: 404 }) };

  // The administrator session is separate from Supabase Auth. Validate its signature on
  // the server instead of accepting a role or email supplied by the browser.
  const adminEmail = getAdminEmailFromCookie(request.headers.get('cookie'));
  if (adminEmail) return {
    role: rawRole,
    isAdmin: true,
    adminEmail,
    identity: { authUserId: ADMIN_ROOM_AUTHOR_ID, name: 'HMSI Admin' },
  };
  // An admin room UI must never silently become a portal-user room when its admin
  // cookie expires. The header only selects this fail-closed path; it grants no access.
  if (request.headers.get(ADMIN_ROOM_ACCESS_HEADER) === ADMIN_ROOM_ACCESS_VALUE) {
    return { error: NextResponse.json({ error: 'Administrator sign-in is required.' }, { status: 401 }) };
  }

  const identity = await getPortalIdentity(request, options);
  if (!identity) return { error: NextResponse.json({ error: 'Portal sign-in is required.' }, { status: 401 }) };
  if (identity.role !== rawRole) return { error: NextResponse.json({ error: 'This room is restricted to the matching active HMSI role.' }, { status: 403 }) };
  return { identity, role: rawRole, isAdmin: false };
}

export type RoomAuthorBadge = 'admin' | PortalRole;
/** Badge shown next to a message author. Admin posts use the nil author ID; portal posts can only come from the room's own role. */
export function authorBadge(authorAuthUserId: string, room: PortalRole): RoomAuthorBadge {
  return authorAuthUserId === ADMIN_ROOM_AUTHOR_ID ? 'admin' : room;
}

export const ROOM_TOPICS = [
  { id: 'general', label: 'General' },
  { id: 'field_teams', label: 'Field teams' },
  { id: 'training', label: 'Training' },
  { id: 'questions', label: 'Questions' },
] as const;
export type RoomTopic = (typeof ROOM_TOPICS)[number]['id'];
export const ROOM_PIN_LIMIT = 5;
export function isRoomTopic(value: unknown): value is RoomTopic { return ROOM_TOPICS.some((topic) => topic.id === value); }

/** Best-effort audit record for pins and moderation decisions. The decision itself is already saved on the report or message. */
export async function recordRoomAudit(admin: { from: (table: string) => any }, input: { room: string; action: 'notice_pinned' | 'notice_unpinned' | 'report_dismissed' | 'report_removed' | 'message_removed'; actorEmail: string; messageId?: string | null }) {
  const result = await admin.from('role_room_audit_events').insert({ room_role: input.room, action: input.action, actor_email: input.actorEmail, message_id: input.messageId || null });
  if (result?.error) console.warn('[Rooms] Audit event was not recorded:', result.error.message);
}
