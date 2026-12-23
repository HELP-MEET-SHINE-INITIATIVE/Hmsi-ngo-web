import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import NewsSubmissionPortal from '../../../components/NewsSubmissionPortal';
import PortalSessionRestore from '../../../components/PortalSessionRestore';
import { getPortalIdentity, hasRenewablePortalSession } from '../../../lib/portalAuth';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Submit News | HMSI Portal', robots: { index: false, follow: false } };

export default async function SubmitNewsPage() {
  const requestHeaders = await headers();
  const request = new Request('https://www.hmsi.org.ng/portal/submit-news', { headers: { cookie: requestHeaders.get('cookie') || '' } });
  const identity = await getPortalIdentity(request);
  if (!identity && hasRenewablePortalSession(request)) return <PortalSessionRestore to="/portal/submit-news" />;
  if (!identity) redirect('/login');
  return <NewsSubmissionPortal name={identity.name} publisherRole={identity.publisherRole} />;
}
