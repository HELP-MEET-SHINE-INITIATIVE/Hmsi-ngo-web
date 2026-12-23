import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import PortalTasksContent from '../my-tasks/PortalTasksContent';
import PortalSessionRestore from '../../../components/PortalSessionRestore';
import { getPortalIdentity, hasRenewablePortalSession } from '../../../lib/portalAuth';

export const dynamic = 'force-dynamic';

export default async function WorkerPortalPage() {
  const cookie = (await cookies()).toString();
  const request = new Request('https://www.hmsi.org.ng/portal/worker', { headers: { cookie } });
  const identity = await getPortalIdentity(request);
  if (!identity && hasRenewablePortalSession(request)) return <PortalSessionRestore to="/portal/worker" />;
  if (!identity) redirect('/login');
  if (identity.role !== 'worker') redirect('/portal');
  return <PortalTasksContent expectedRole="worker" />;
}
