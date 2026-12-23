import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import PortalSessionRestore from '../../components/PortalSessionRestore';
import { getPortalIdentity, hasRenewablePortalSession } from '../../lib/portalAuth';

export const dynamic = 'force-dynamic';

const destination = {
  worker: '/portal/worker',
  volunteer: '/portal/volunteer',
  member: '/portal/member',
} as const;

export default async function PortalEntryPage() {
  const cookie = (await cookies()).toString();
  const request = new Request('https://www.hmsi.org.ng/portal', { headers: { cookie } });
  const identity = await getPortalIdentity(request);
  if (!identity) {
    if (hasRenewablePortalSession(request)) return <PortalSessionRestore to="/portal" />;
    redirect('/login');
  }
  redirect(destination[identity.role]);
}
