import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import RoleRoom from '../../components/RoleRoom';
import PortalSessionRestore from '../../components/PortalSessionRestore';
import { getAdminEmailFromCookie } from '../../lib/adminSession';
import { getPortalIdentity, hasRenewablePortalSession } from '../../lib/portalAuth';

export const metadata: Metadata = { title: 'HMSI Member Lounge | HMSI', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function MemberRoomPage() {
  const cookie = (await cookies()).toString();
  const request = new Request('https://www.hmsi.org.ng/member-room', { headers: { cookie } });
  if (getAdminEmailFromCookie(cookie)) return <RoleRoom role="member" isAdmin />;
  const identity = await getPortalIdentity(request);
  if (!identity && hasRenewablePortalSession(request)) return <PortalSessionRestore to="/member-room" />;
  if (!identity || identity.role !== 'member') redirect('/login');
  return <RoleRoom role="member" />;
}
