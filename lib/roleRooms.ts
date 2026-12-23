import { NextResponse } from 'next/server';
import { getPortalIdentity, type PortalRole } from './portalAuth';

export const ROOM_ROLES: PortalRole[] = ['worker', 'volunteer', 'member'];
export const ROOM_MESSAGE_LIMIT = 2000;
/** Administrators sign in without a Supabase Auth account, so their room posts use the nil UUID as author. */
export const ADMIN_ROOM_AUTHOR_ID = '00000000-0000-0000-0000-000000000000';

export function isRoomRole(value: unknown): value is PortalRole { return ROOM_ROLES.includes(value as PortalRole); }

export async function authorizeRoleRoom(request: Request, rawRole: string, options?: { allowCached?: boolean }) {
  if (!isRoomRole(rawRole)) return { error: NextResponse.json({ error: 'Room not found.' }, { status: 404 }) };
  const identity = await getPortalIdentity(request, options);
  if (!identity) return { error: NextResponse.json({ error: 'Portal sign-in is required.' }, { status: 401 }) };
  if (identity.role !== rawRole) return { error: NextResponse.json({ error: 'This room is restricted to the matching active HMSI role.' }, { status: 403 }) };
  return { identity, role: rawRole };
}
