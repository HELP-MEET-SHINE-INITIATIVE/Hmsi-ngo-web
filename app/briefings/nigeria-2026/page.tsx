import type { Metadata } from 'next';
import Footer from '../../../components/Footer';
import JsonLd from '../../../components/JsonLd';
import NigeriaBriefing from '../../../components/NigeriaBriefing';
import { NIGERIA_BRIEFING_DESCRIPTION, NIGERIA_BRIEFING_PATH, NIGERIA_BRIEFING_PUBLISHED, NIGERIA_BRIEFING_TITLE } from '../../../lib/nigeriaBriefing';
import { articleSchema, breadcrumbSchema, DEFAULT_SHARE_IMAGE, pageMetadata, SITE_URL } from '../../../lib/seo';

const baseMetadata = pageMetadata({
  title: { absolute: NIGERIA_BRIEFING_TITLE },
  description: NIGERIA_BRIEFING_DESCRIPTION,
  path: NIGERIA_BRIEFING_PATH,
});

export const metadata: Metadata = {
  ...baseMetadata,
  alternates: { ...baseMetadata.alternates, types: { 'application/rss+xml': `${SITE_URL}/rss.xml` } },
};

export default function Nigeria2026BriefingPage() {
  return <><JsonLd data={breadcrumbSchema({ name: 'Nigeria 2026 Briefing', path: NIGERIA_BRIEFING_PATH })} /><JsonLd data={articleSchema({ type: 'Article', title: NIGERIA_BRIEFING_TITLE, description: NIGERIA_BRIEFING_DESCRIPTION, path: NIGERIA_BRIEFING_PATH, image: DEFAULT_SHARE_IMAGE.url, author: 'Help Meet Shine Initiative (HMSI)', publishedAt: NIGERIA_BRIEFING_PUBLISHED })} /><NigeriaBriefing /><Footer /></>;
}
