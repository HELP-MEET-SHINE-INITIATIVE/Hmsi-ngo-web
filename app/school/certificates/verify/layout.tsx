import type { Metadata } from 'next';
import { pageMetadata } from '../../../../lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Verify a School Certificate',
  description: 'Check that an HMSI School certificate is genuine.',
  path: '/school/certificates/verify',
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
