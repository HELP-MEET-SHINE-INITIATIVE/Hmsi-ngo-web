import type { Metadata } from 'next';
import Footer from '../../components/Footer';
import JsonLd from '../../components/JsonLd';
import NewsPageContent from '../../components/NewsPageContent';
import { getPublishedNews, orUndefined } from '../../lib/publicContent';
import { breadcrumbSchema, pageMetadata } from '../../lib/seo';

export const revalidate = 60;

export const metadata: Metadata = pageMetadata({
  title: 'NGO News and Community Updates from Nigeria',
  description: 'Read Help Meet Shine Initiative news, field updates, community milestones, and published humanitarian stories from Nigeria and Africa.',
  path: '/news',
});

export default async function NewsPage() {
  const articles = await orUndefined(getPublishedNews());
  return (
    <div className="min-h-screen bg-[#f6f4ef]">
      <JsonLd data={breadcrumbSchema({ name: 'News', path: '/news' })} />
      <NewsPageContent initialArticles={articles} />
      <Footer />
    </div>
  );
}
