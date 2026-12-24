import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import RoleRoom from '../../components/RoleRoom';
import PortalSessionRestore from '../../components/PortalSessionRestore';
import { getAdminEmailFromCookie } from '../../lib/adminSession';
import { getPortalIdentity, hasRenewablePortalSession } from '../../lib/portalAuth';

export const metadata: Metadata = {
  title: 'Worker Operations & Daily Activities | HMSI',
  description: 'Restricted operations room for active HMSI workers.',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function WorkerRoomPage() {
  const cookie = (await cookies()).toString();
  const request = new Request('https://www.hmsi.org.ng/worker-room', { headers: { cookie } });
  if (getAdminEmailFromCookie(cookie)) return <RoleRoom role="worker" isAdmin />;
  const identity = await getPortalIdentity(request);
  if (!identity && hasRenewablePortalSession(request)) return <PortalSessionRestore to="/worker-room" />;
  if (!identity || identity.role !== 'worker') redirect('/login');
  return <RoleRoom role="worker" />;
}
