import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import FundraiserContent from './FundraiserContent';
import JsonLd from '../../../components/JsonLd';
import { getFundraiserById } from '../../../lib/fundraisers';
import { orUndefined } from '../../../lib/publicContent';
import { SITE_URL, breadcrumbSchema, pageMetadata, shareImageUrl, summarize } from '../../../lib/seo';

type Props = {
  params: Promise<{ id: string }>;
};

export const dynamic = 'force-dynamic';

const loadFundraiser = cache((id: string) => orUndefined(getFundraiserById(id)));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = (await params).id;
  const fundraiser = await loadFundraiser(id);
  if (!fundraiser) return { title: 'Fundraiser' };

  return pageMetadata({
    title: fundraiser.title,
    description: summarize(fundraiser.description),
    path: `/fundraise/${id}`,
    image: { url: shareImageUrl(fundraiser.image), alt: fundraiser.title },
  });
}

export default async function FundraiserPage({ params }: Props) {
  const id = (await params).id;
  const fundraiser = await loadFundraiser(id);
  if (fundraiser === null) notFound();
  if (!fundraiser) return <FundraiserContent />;

  const url = `${SITE_URL}/fundraise/${id}`;
  const image = shareImageUrl(fundraiser.image);
  const description = summarize(fundraiser.description, 300);
  const donateActionSchema = {
    '@context': 'https://schema.org',
    '@type': 'DonateAction',
    name: `Donate to ${fundraiser.title}`,
    description,
    image,
    recipient: { '@id': `${SITE_URL}/#organization` },
    target: {
      '@type': 'EntryPoint',
      urlTemplate: url,
      actionPlatform: ['http://schema.org/DesktopWebPlatform', 'http://schema.org/MobileWebPlatform'],
    },
  };
  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: fundraiser.title,
    description,
    image,
    mainEntityOfPage: url,
    datePublished: fundraiser.createdAt,
    author: { '@id': `${SITE_URL}/#organization` },
    publisher: { '@id': `${SITE_URL}/#organization` },
  };

  return (
    <>
      <JsonLd data={breadcrumbSchema({ name: 'Fundraise', path: '/fundraise' }, { name: fundraiser.title, path: `/fundraise/${id}` })} />
      <JsonLd data={donateActionSchema} />
      <JsonLd data={articleSchema} />
      <FundraiserContent key={id} initialFundraiser={fundraiser} />
    </>
  );
}
