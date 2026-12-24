import { NIGERIA_BRIEFING_DESCRIPTION, NIGERIA_BRIEFING_PATH, NIGERIA_BRIEFING_PUBLISHED, NIGERIA_BRIEFING_TITLE } from '../../lib/nigeriaBriefing';
import { SITE_URL } from '../../lib/seo';

export const dynamic = 'force-static';

const escapeXml = (value: string) => value.replace(/[<>&"']/g, (character) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[character]!);

export function GET() {
  const channelUrl = `${SITE_URL}/rss.xml`;
  const briefingUrl = `${SITE_URL}${NIGERIA_BRIEFING_PATH}`;
  const publicationDate = new Date(NIGERIA_BRIEFING_PUBLISHED).toUTCString();
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Help Meet Shine Initiative (HMSI) — Briefings</title>
    <link>${SITE_URL}</link>
    <description>Public humanitarian briefings and source-linked updates from Help Meet Shine Initiative.</description>
    <language>en-ng</language>
    <lastBuildDate>${publicationDate}</lastBuildDate>
    <atom:link href="${channelUrl}" rel="self" type="application/rss+xml" />
    <item>
      <title>${escapeXml(NIGERIA_BRIEFING_TITLE)}</title>
      <link>${briefingUrl}</link>
      <guid isPermaLink="true">${briefingUrl}</guid>
      <description>${escapeXml(NIGERIA_BRIEFING_DESCRIPTION)}</description>
      <pubDate>${publicationDate}</pubDate>
    </item>
  </channel>
</rss>`;

  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } });
}
