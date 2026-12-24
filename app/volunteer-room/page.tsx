import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import RoleRoom from '../../components/RoleRoom';
import PortalSessionRestore from '../../components/PortalSessionRestore';
import { getAdminEmailFromCookie } from '../../lib/adminSession';
import { getPortalIdentity, hasRenewablePortalSession } from '../../lib/portalAuth';

export const metadata: Metadata = {
  title: 'Volunteer Community Room | HMSI',
  description: 'Restricted collaboration room for active HMSI volunteers.',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function VolunteerRoomPage() {
  const cookie = (await cookies()).toString();
  const request = new Request('https://www.hmsi.org.ng/volunteer-room', { headers: { cookie } });
  if (getAdminEmailFromCookie(cookie)) return <RoleRoom role="volunteer" isAdmin />;
  const identity = await getPortalIdentity(request);
  if (!identity && hasRenewablePortalSession(request)) return <PortalSessionRestore to="/volunteer-room" />;
  if (!identity || identity.role !== 'volunteer') redirect('/login');
  return <RoleRoom role="volunteer" />;
}
