import type { Metadata } from 'next';
import DonateForm from './DonateForm';
import { pageMetadata } from '../../lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Donate to NGO Work in Nigeria',
  description: 'Donate securely to Help Meet Shine Initiative (HMSI) and help fund humanitarian work, community support, and opportunity across Nigeria and Africa.',
  path: '/donate',
});

export default function DonatePage() {
  return <DonateForm />;
}
