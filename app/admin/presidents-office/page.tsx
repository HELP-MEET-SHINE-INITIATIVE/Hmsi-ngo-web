import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getAdminEmailFromCookie } from '../../../lib/adminSession';
import PresidentOfficeDashboard from './PresidentOfficeDashboard';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: "President's Office | HMSI Admin", robots: { index: false, follow: false } };

export default async function PresidentsOfficePage() {
  const cookieStore = await cookies();
  if (!getAdminEmailFromCookie(cookieStore.toString())) redirect('/hmsi-control');
  return <PresidentOfficeDashboard />;
}
