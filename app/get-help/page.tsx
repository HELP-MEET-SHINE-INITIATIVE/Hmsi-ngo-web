import type { Metadata } from 'next';
import PrivateHelpRequestForm from './PrivateHelpRequestForm';

export const metadata: Metadata = {
  title: 'Request Private Support | HMSI',
  description: 'Send a private request for support review to Help Meet Shine Initiative. This is separate from public fundraising.',
  openGraph: {
    title: 'Request Private Support | HMSI',
    description: 'Contact HMSI privately about a support need. Submitting a request does not create a public fundraiser.',
    url: 'https://www.hmsi.org.ng/get-help',
  },
  alternates: { canonical: 'https://www.hmsi.org.ng/get-help' },
};

export default function GetHelpPage() {
  return <PrivateHelpRequestForm />;
}
