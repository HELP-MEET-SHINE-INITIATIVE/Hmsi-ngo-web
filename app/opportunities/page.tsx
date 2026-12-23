import type { Metadata } from 'next';
import JsonLd from '../../components/JsonLd';
import { getOpenOpportunities, orUndefined } from '../../lib/publicContent';
import { breadcrumbSchema, pageMetadata } from '../../lib/seo';
import OpportunitiesContent from './OpportunitiesContent';

export const revalidate = 60;

export const metadata: Metadata = pageMetadata({
  title: 'NGO Volunteer and Worker Opportunities in Nigeria',
  description: 'Find volunteer opportunities, worker positions, and practical ways to contribute to Help Meet Shine Initiative across Nigeria and Africa.',
  path: '/opportunities',
});

export default async function OpportunitiesPage() {
  const opportunities = await orUndefined(getOpenOpportunities());
  return (
    <>
      <JsonLd data={breadcrumbSchema({ name: 'Opportunities', path: '/opportunities' })} />
      <OpportunitiesContent initialOpportunities={opportunities} />
    </>
  );
}
