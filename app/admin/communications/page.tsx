import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ADMIN_SESSION_COOKIE, getAdminEmailFromCookie } from '../../../lib/adminSession';
import CommunicationsWorkspace from '../../../components/CommunicationsWorkspace';
export const metadata: Metadata = { title: 'Communications Inbox | HMSI Admin', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function CommunicationsPage() { const store = await cookies(); const token = store.get(ADMIN_SESSION_COOKIE)?.value; if (!getAdminEmailFromCookie(token ? `${ADMIN_SESSION_COOKIE}=${token}` : null)) redirect('/hmsi-control'); return <CommunicationsWorkspace />; }
