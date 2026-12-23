import type { Metadata } from 'next';
import { pageMetadata } from '../../lib/seo';

const schoolMetadata = pageMetadata({
  title: 'Human Rights & Humanitarian Service School',
  description: 'Learn dignity-centred service, safeguarding, community accountability, ethical records, and humanitarian teamwork with the HMSI School.',
  path: '/school',
});

export const metadata: Metadata = {
  ...schoolMetadata,
  // The template must be repeated: a layout with a plain title removes the brand from the pages below it.
  title: { default: 'Human Rights & Humanitarian Service School', template: '%s | HMSI' },
  // './' keeps the certificate pages below from claiming to be a copy of this one.
  alternates: { canonical: './' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
