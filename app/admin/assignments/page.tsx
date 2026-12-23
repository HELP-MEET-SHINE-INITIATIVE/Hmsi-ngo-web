import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getAdminEmailFromCookie } from '../../../lib/adminSession';
import AssignmentsManager from './AssignmentsManager';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Worker Assignments | HMSI Admin', robots: { index: false, follow: false } };

export default async function AdminAssignmentsPage() {
  const cookieStore = await cookies();
  if (!getAdminEmailFromCookie(cookieStore.toString())) redirect('/hmsi-control');
  return <main className="min-h-screen bg-[#f6f4ef] px-5 py-8 text-[#17221e] sm:px-8"><div className="mx-auto max-w-7xl"><AssignmentsManager /></div></main>;
}
