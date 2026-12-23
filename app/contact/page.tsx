import type { Metadata } from 'next';
import ContactForm from './ContactForm';
import { pageMetadata } from '../../lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Contact an NGO in Benin City, Nigeria',
  description: 'Contact Help Meet Shine Initiative (HMSI) for NGO partnerships, support, volunteering, and general enquiries across Nigeria and Africa.',
  path: '/contact',
});

export default function ContactPage() {
  return <ContactForm />;
}
