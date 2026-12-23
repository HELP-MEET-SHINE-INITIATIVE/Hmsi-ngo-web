import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import FeaturedStoryContent from '../../../components/FeaturedStoryContent';
import JsonLd from '../../../components/JsonLd';
import { getPublishedStory, getRelatedStories, orUndefined } from '../../../lib/publicContent';
import { articleSchema, breadcrumbSchema, pageMetadata, shareImageUrl, summarize } from '../../../lib/seo';

type Props = { params: Promise<{ id: string }> };

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = (await params).id;
  const story = await orUndefined(getPublishedStory(id));
  if (!story) return { title: 'Field Story' };

  return pageMetadata({
    title: story.title,
    description: summarize(story.excerpt || story.body),
    path: `/stories/${id}`,
    image: story.image_url ? { url: shareImageUrl(story.image_url), alt: story.title } : undefined,
    article: { publishedTime: story.published_at || story.created_at, modifiedTime: story.updated_at || undefined, author: story.author_name },
  });
}

export default async function FeaturedStoryPage({ params }: Props) {
  const id = (await params).id;
  const story = await orUndefined(getPublishedStory(id));
  if (story === null) notFound();
  if (!story) return <FeaturedStoryContent />;

  const related = await orUndefined(getRelatedStories(story));
  return (
    <>
      <JsonLd data={breadcrumbSchema({ name: 'Field Stories', path: '/stories' }, { name: story.title, path: `/stories/${id}` })} />
      <JsonLd data={articleSchema({ type: 'Article', title: story.title, description: story.excerpt || story.body, path: `/stories/${id}`, image: story.image_url, author: story.author_name, publishedAt: story.published_at || story.created_at, updatedAt: story.updated_at })} />
      <FeaturedStoryContent key={id} initialStory={story} initialRelated={related} />
    </>
  );
}
