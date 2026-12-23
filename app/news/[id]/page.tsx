import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Footer from '../../../components/Footer';
import JsonLd from '../../../components/JsonLd';
import NewsArticleContent from '../../../components/NewsArticleContent';
import { getPublishedNewsArticle, orUndefined } from '../../../lib/publicContent';
import { articleSchema, breadcrumbSchema, pageMetadata, shareImageUrl, summarize } from '../../../lib/seo';

type Props = { params: Promise<{ id: string }> };

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const article = await orUndefined(getPublishedNewsArticle(id));
  if (!article) return { title: 'News Update' };

  return pageMetadata({
    title: article.headline,
    description: summarize(article.summary || article.body),
    path: `/news/${id}`,
    image: article.image_url ? { url: shareImageUrl(article.image_url), alt: article.headline } : undefined,
    article: { publishedTime: article.published_at || article.created_at, modifiedTime: article.updated_at || undefined, author: article.author_name },
  });
}

export default async function NewsArticlePage({ params }: Props) {
  const { id } = await params;
  const article = await orUndefined(getPublishedNewsArticle(id));
  if (article === null) notFound();

  return (
    <div className="min-h-screen bg-[#f6f4ef]">
      {article && (
        <>
          <JsonLd data={breadcrumbSchema({ name: 'News', path: '/news' }, { name: article.headline, path: `/news/${id}` })} />
          <JsonLd data={articleSchema({ type: 'NewsArticle', title: article.headline, description: article.summary || article.body, path: `/news/${id}`, image: article.image_url, author: article.author_name, publishedAt: article.published_at || article.created_at, updatedAt: article.updated_at })} />
        </>
      )}
      <NewsArticleContent key={id} initialArticle={article} />
      <Footer />
    </div>
  );
}
