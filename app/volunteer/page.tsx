import type { Metadata } from 'next';
import VolunteerForm from './VolunteerForm';
import { pageMetadata } from '../../lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Volunteer with an NGO in Nigeria',
  description: 'Volunteer with Help Meet Shine Initiative (HMSI) and bring your skills, time, and local knowledge to community-led work across Nigeria and Africa.',
  path: '/volunteer',
});

export default function VolunteerPage() {
  return <VolunteerForm />;
}
