import type { Metadata } from 'next';
import VolunteerForm from '../volunteer/VolunteerForm';
import { pageMetadata } from '../../lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Apply to Work with an NGO in Nigeria',
  description: 'Apply to work with Help Meet Shine Initiative (HMSI) in Nigeria. Worker applications are reviewed and approved by HMSI administrators.',
  path: '/worker-apply',
});

export default function WorkerApplyPage() {
  return <VolunteerForm applicationRole="worker" />;
}
