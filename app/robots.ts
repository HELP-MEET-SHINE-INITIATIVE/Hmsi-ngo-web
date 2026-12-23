import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      // Google runs our pages' scripts but skips any request blocked here, so the read-only
      // feeds behind the homepage and catalogue sections must stay open. /api/public/supporters is
      // left out on purpose: it returns donor names, which do not belong in search results.
      allow: ['/', '/api/fundraisers', '/api/stories', '/api/news$', '/api/news?', '/api/opportunities', '/api/school/modules'],
      // Private pages are not listed: they send "noindex" (next.config.mjs), which Google can only
      // see if it may open them, and this public file should not advertise the admin address.
      disallow: ['/api/'],
    },
    sitemap: 'https://www.hmsi.org.ng/sitemap.xml',
  };
}
