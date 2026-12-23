import type { Metadata } from 'next';
import { pageMetadata } from '../../../lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Request School Enrolment',
  description: 'Request a place in the HMSI School learning pathway for human rights, safeguarding, and humanitarian service.',
  path: '/school/enroll',
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
