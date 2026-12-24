import type { MetadataRoute } from 'next';
import { getFundraisers } from '../lib/fundraisers';
import { getPublishedNews, getPublishedStories, orUndefined } from '../lib/publicContent';
import { SITE_URL } from '../lib/seo';

export const dynamic = 'force-dynamic';

// Pages anyone can use without signing in. Leave out pages that are "noindex" in next.config.mjs.
const PUBLIC_PAGES = [
  '',
  '/about',
  '/contact',
  '/donate',
  '/fundraise',
  '/impact',
  '/news',
  '/security-briefing',
  '/briefings/nigeria-2026',
  '/stories',
  '/volunteer',
  '/opportunities',
  '/worker-apply',
  '/member-apply',
  '/get-help',
  '/school',
  '/school/enroll',
  '/fundraising-growth',
  '/partnerships',
  '/transparency',
  '/safeguarding',
  '/certificates/verify',
  '/school/certificates/verify',
  '/instagram',
  '/privacy',
  '/cookies',
  '/terms',
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [fundraisers, stories, news] = await Promise.all([
    orUndefined(getFundraisers()),
    orUndefined(getPublishedStories(1000)),
    orUndefined(getPublishedNews(1000)),
  ]);

  return [
    // No lastModified here: Google ignores the field across the site when the dates are not real.
    ...PUBLIC_PAGES.map((path) => ({ url: `${SITE_URL}${path}` })),
    ...(fundraisers || []).map((fundraiser) => ({ url: `${SITE_URL}/fundraise/${fundraiser.id}`, lastModified: new Date(fundraiser.createdAt) })),
    ...(stories || []).map((story) => ({ url: `${SITE_URL}/stories/${story.id}`, lastModified: new Date(story.updated_at || story.published_at || story.created_at) })),
    ...(news || []).map((article) => ({ url: `${SITE_URL}/news/${article.id}`, lastModified: new Date(article.updated_at || article.published_at || article.created_at) })),
  ];
}
