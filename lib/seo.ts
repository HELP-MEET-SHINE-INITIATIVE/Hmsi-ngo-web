import type { Metadata } from 'next';

export const SITE_URL = 'https://www.hmsi.org.ng';
export const SITE_NAME = 'Help Meet Shine Initiative';

type ShareImage = { url: string; alt: string; width?: number; height?: number };

// Keep this file small: WhatsApp and some other apps drop previews with heavy images.
export const DEFAULT_SHARE_IMAGE: ShareImage = {
  url: `${SITE_URL}/opengraph-image.jpg`,
  width: 1200,
  height: 630,
  alt: 'An HMSI volunteer hands a food package to a child during a community outreach',
};

export function absoluteUrl(path: string) {
  return path.startsWith('http') ? path : `${SITE_URL}${path}`;
}

/** Photos in /public are 1–2 MB originals, so link previews get the resized copy. Uploads are already optimized. */
export function shareImageUrl(image: string) {
  return image.startsWith('/images/') ? `${SITE_URL}/_next/image?url=${encodeURIComponent(image)}&w=1200&q=75` : absoluteUrl(image);
}

/** One line of plain text, cut at a word, short enough for a search result. */
export function summarize(text: string, maxLength = 155) {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= maxLength) return line;
  const cut = line.slice(0, maxLength - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > maxLength / 2 ? cut.slice(0, lastSpace) : cut).replace(/[\s.,;:–—-]+$/, '')}…`;
}

type PageMetadata = {
  /** Without the brand for ordinary pages; an absolute title bypasses the root suffix. */
  title: string | { absolute: string };
  description: string;
  path: string;
  image?: ShareImage;
  article?: { publishedTime: string; modifiedTime?: string; author: string };
};

/**
 * Metadata for an indexable page. Next.js replaces `openGraph` and `twitter` as whole objects,
 * so a page that sets only some of their fields silently loses the share image.
 */
export function pageMetadata({ title, description, path, image = DEFAULT_SHARE_IMAGE, article }: PageMetadata): Metadata {
  const url = `${SITE_URL}${path}`;
  const shareTitle = typeof title === 'string' ? `${title} | HMSI` : title.absolute;
  const shared = { title: shareTitle, description, url, siteName: SITE_NAME, locale: 'en_NG', images: [image] };
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: article
      ? { ...shared, type: 'article', publishedTime: article.publishedTime, modifiedTime: article.modifiedTime, authors: [article.author] }
      : { ...shared, type: 'website' },
    twitter: { card: 'summary_large_image', title: shareTitle, description, images: [image.url] },
  };
}

/** Schema.org breadcrumb trail. "Home" is added for you. */
export function breadcrumbSchema(...trail: Array<{ name: string; path: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [{ name: 'Home', path: '' }, ...trail].map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: `${SITE_URL}${item.path}`,
    })),
  };
}

/** Schema.org article for a field story or news update. */
export function articleSchema(input: { type: 'Article' | 'NewsArticle'; title: string; description: string; path: string; image: string | null; author: string; publishedAt: string; updatedAt?: string | null }) {
  return {
    '@context': 'https://schema.org',
    '@type': input.type,
    headline: input.title,
    description: summarize(input.description),
    mainEntityOfPage: `${SITE_URL}${input.path}`,
    image: input.image ? shareImageUrl(input.image) : DEFAULT_SHARE_IMAGE.url,
    datePublished: input.publishedAt,
    dateModified: input.updatedAt || input.publishedAt,
    author: { '@type': /hmsi|help[- ]meet/i.test(input.author) ? 'Organization' : 'Person', name: input.author },
    publisher: { '@id': `${SITE_URL}/#organization` },
  };
}
