import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getAdminEmailFromCookie } from '../../../lib/adminSession';
import VolunteerAssignmentsManager from './VolunteerAssignmentsManager';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Volunteer Assignments | HMSI Admin', robots: { index: false, follow: false } };

export default async function AdminVolunteerAssignmentsPage() {
  const cookieStore = await cookies();
  if (!getAdminEmailFromCookie(cookieStore.toString())) redirect('/hmsi-control');
  return <main className="min-h-screen bg-[#f6f4ef] px-5 py-8 text-[#17221e] sm:px-8"><div className="mx-auto max-w-7xl"><VolunteerAssignmentsManager /></div></main>;
}
