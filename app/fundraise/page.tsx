import type { Metadata } from 'next';
import FundraiseContent from './FundraiseContent';
import JsonLd from '../../components/JsonLd';
import { getFundraisers } from '../../lib/fundraisers';
import { orUndefined } from '../../lib/publicContent';
import { SITE_URL, breadcrumbSchema, pageMetadata } from '../../lib/seo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = pageMetadata({
  title: 'Support Verified NGO Causes in Nigeria',
  description: 'Browse verified fundraising causes and support people facing medical, education, housing, and emergency needs across Nigeria and Africa through HMSI.',
  path: '/fundraise',
  image: { url: `${SITE_URL}/images/fundraise-community-hero.webp`, alt: 'HMSI period hygiene outreach supporting young girls with menstrual health kits' },
});

export default async function FundraisePage() {
  const fundraisers = await orUndefined(getFundraisers());
  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: (fundraisers || []).map((fundraiser, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      url: `${SITE_URL}/fundraise/${fundraiser.id}`,
      name: fundraiser.title,
    })),
  };

  return (
    <>
      <JsonLd data={breadcrumbSchema({ name: 'Fundraise', path: '/fundraise' })} />
      {fundraisers?.length ? <JsonLd data={itemListSchema} /> : null}
      <FundraiseContent initialFundraisers={fundraisers} />
    </>
  );
}
