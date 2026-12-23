import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getAdminEmailFromCookie } from '../../../lib/adminSession';
import GovernanceDashboard from './GovernanceDashboard';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Governance | HMSI Admin', robots: { index: false, follow: false } };

export default async function GovernancePage() {
  const cookieStore = await cookies();
  if (!getAdminEmailFromCookie(cookieStore.toString())) redirect('/hmsi-control');
  return <GovernanceDashboard />;
}
