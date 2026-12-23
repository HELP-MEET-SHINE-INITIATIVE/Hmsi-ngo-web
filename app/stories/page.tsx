import type { Metadata } from 'next';
import FieldStoriesArchive from '../../components/FieldStoriesArchive';
import JsonLd from '../../components/JsonLd';
import { getPublishedStories, orUndefined } from '../../lib/publicContent';
import { breadcrumbSchema, pageMetadata } from '../../lib/seo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = pageMetadata({
  title: 'Field Stories: Community Impact Across Nigeria',
  description: 'Read approved field stories from Help Meet Shine Initiative teams, volunteers, and community partners across Nigeria and Africa.',
  path: '/stories',
});

export default async function StoriesPage() {
  const stories = await orUndefined(getPublishedStories());
  return (
    <>
      <JsonLd data={breadcrumbSchema({ name: 'Field Stories', path: '/stories' })} />
      <FieldStoriesArchive initialStories={stories} />
    </>
  );
}
