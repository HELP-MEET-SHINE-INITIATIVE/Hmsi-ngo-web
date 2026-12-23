import type { Metadata } from 'next';
import { pageMetadata } from '../../lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Join HMSI as a Member',
  description: 'Request general membership of Help Meet Shine Initiative (HMSI), a nonprofit in Benin City, Nigeria. HMSI reviews every request.',
  path: '/member-apply',
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
