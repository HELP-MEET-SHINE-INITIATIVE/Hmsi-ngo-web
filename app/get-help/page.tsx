import type { Metadata } from 'next';
import CreateFundraiserContent from '../fundraise/create/CreateFundraiserContent';
import { pageMetadata } from '../../lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Get Help from an NGO in Nigeria',
  description: 'Request support for medical bills, education, housing, or an urgent need through Help Meet Shine Initiative (HMSI) in Nigeria.',
  path: '/get-help',
});

export default function GetHelpPage() {
  return <CreateFundraiserContent mode="help" />;
}
