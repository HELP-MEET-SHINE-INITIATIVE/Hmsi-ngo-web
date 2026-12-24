import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Metadata } from 'next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase } from './helpers/fakeSupabase';

const mocks = vi.hoisted(() => ({ supabase: null as unknown }));

vi.mock('../lib/supabaseAdmin', () => ({
  getSupabaseAdmin: () => mocks.supabase,
  hasSupabaseConfig: () => Boolean(mocks.supabase),
  getSupabaseStorageBucket: () => 'test-bucket',
}));

import nextConfig from '../next.config.mjs';
import robots from '../app/robots';
import sitemap from '../app/sitemap';
import { GET as getNews } from '../app/api/news/route';
import { GET as getStories } from '../app/api/stories/route';
import NewsArticlePage, { generateMetadata as newsMetadata } from '../app/news/[id]/page';
import FeaturedStoryPage, { generateMetadata as storyMetadata } from '../app/stories/[id]/page';
import { SITE_URL, pageMetadata, shareImageUrl, summarize } from '../lib/seo';

const STORY = '11111111-1111-4111-8111-111111111111';
const DRAFT = '22222222-2222-4222-8222-222222222222';
const ARTICLE = '33333333-3333-4333-8333-333333333333';
const APPROVED_ARTICLE = '44444444-4444-4444-8444-444444444444';
const MISSING = '55555555-5555-4555-8555-555555555555';

const story = { id: STORY, title: 'Food for Oredo', excerpt: 'Volunteers shared food.', body: 'Full text', category: 'Relief', image_url: '/images/outreach-1.png', author_name: 'Ada', author_email: 'ada@example.com', approved_by: 'boss@example.com', status: 'published', published_at: '2026-12-01T10:00:00Z', created_at: '2026-11-30T10:00:00Z', updated_at: '2026-12-02T10:00:00Z' };
const article = { id: ARTICLE, headline: 'New school year', summary: 'Learners start.', body: 'Full text', category: 'News', image_url: null, author_name: 'HMSI News', author_email: 'editor@example.com', verification_notes: 'private note', status: 'published', published_at: '2026-12-03T10:00:00Z', created_at: '2026-12-03T10:00:00Z', updated_at: null };

const props = (id: string) => ({ params: Promise.resolve({ id }) });
const isNotFound = expect.objectContaining({ digest: 'NEXT_HTTP_ERROR_FALLBACK;404' });
let database: ReturnType<typeof fakeSupabase>;

beforeEach(() => {
  database = fakeSupabase({
    featured_story_drafts: [{ ...story }, { ...story, id: DRAFT, status: 'pending' }],
    news_articles: [{ ...article }, { ...article, id: APPROVED_ARTICLE, status: 'approved' }],
    outreach_gallery_images: [],
    fundraisers: [],
  });
  mocks.supabase = database.client;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => vi.restoreAllMocks());

/** Paths that next.config.mjs marks as noindex, as a matcher. */
async function noindexMatcher() {
  const rules = (await nextConfig.headers!()).filter((rule) => rule.headers.some((header) => header.key === 'X-Robots-Tag'));
  const patterns = rules.map((rule) => new RegExp(`^${rule.source.replace(/\/:path\*$/, '(/.*)?')}$`));
  return (path: string) => patterns.some((pattern) => pattern.test(path));
}

describe('sitemap and robots', () => {
  it('lists published stories and news with their real dates, and nothing unpublished', async () => {
    const entries = await sitemap();
    const byUrl = new Map(entries.map((entry) => [entry.url, entry]));
    expect(byUrl.get(`${SITE_URL}/stories/${STORY}`)?.lastModified).toEqual(new Date(story.updated_at));
    expect(byUrl.get(`${SITE_URL}/news/${ARTICLE}`)?.lastModified).toEqual(new Date(article.published_at));
    expect([...byUrl.keys()].filter((url) => url.includes(DRAFT) || url.includes(APPROVED_ARTICLE))).toEqual([]);
    expect(byUrl.size).toBe(entries.length);
  });

  it('still lists the other pages when one table is down', async () => {
    database.broken.add('news_articles');
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls).toContain(`${SITE_URL}/about`);
    expect(urls).toContain(`${SITE_URL}/stories/${STORY}`);
  });

  it('never lists a page that is marked noindex', async () => {
    const isNoindex = await noindexMatcher();
    const paths = (await sitemap()).map((entry) => entry.url.replace(SITE_URL, '') || '/');
    expect(paths.filter(isNoindex)).toEqual([]);
    expect(['/login', '/projects', '/hmsi-control', '/admin/people', '/fundraise/create', '/api/stories'].filter((path) => !isNoindex(path))).toEqual([]);
  });

  it('does not block pages that need crawlers to see their noindex, and keeps donor names blocked', () => {
    const rules = robots().rules as { allow: string[]; disallow: string[] };
    expect(rules.disallow).toEqual(['/api/']);
    expect(rules.allow.some((path) => path.startsWith('/api/public'))).toBe(false);
  });
});

describe('story and news pages', () => {
  it('describes the record itself, with its own address and share image', async () => {
    const metadata = await storyMetadata(props(STORY));
    expect(metadata).toMatchObject({
      title: story.title,
      description: story.excerpt,
      alternates: { canonical: `${SITE_URL}/stories/${STORY}` },
      openGraph: { type: 'article', url: `${SITE_URL}/stories/${STORY}`, images: [{ url: shareImageUrl(story.image_url) }] },
    });
    expect(await newsMetadata(props(ARTICLE))).toMatchObject({ title: article.headline, openGraph: { images: [{ url: `${SITE_URL}/opengraph-image.jpg` }] } });
  });

  it('returns 404 for unknown and unpublished records', async () => {
    for (const id of [MISSING, DRAFT, 'not-an-id']) await expect(FeaturedStoryPage(props(id))).rejects.toEqual(isNotFound);
    for (const id of [MISSING, APPROVED_ARTICLE, 'not-an-id']) await expect(NewsArticlePage(props(id))).rejects.toEqual(isNotFound);
  });

  it('does not return 404 when the database is down', async () => {
    database.broken.add('featured_story_drafts').add('news_articles');
    await expect(FeaturedStoryPage(props(STORY))).resolves.toBeTruthy();
    await expect(NewsArticlePage(props(ARTICLE))).resolves.toBeTruthy();
  });

  it('leaves staff emails and review notes out of the public feeds', async () => {
    const stories = await (await getStories(new Request('https://hmsi.test/api/stories'))).json();
    const news = await (await getNews(new Request('https://hmsi.test/api/news'))).json();
    expect(stories.stories.map((item: { id: string }) => item.id)).toEqual([STORY]);
    expect(news.articles.map((item: { id: string }) => item.id)).toEqual([ARTICLE]);
    expect(JSON.stringify([stories, news])).not.toMatch(/example\.com|private note/);
  });
});

describe('page metadata', () => {
  it('gives every indexable static page a short title, a description, its own address and a share image', async () => {
    const isNoindex = await noindexMatcher();
    const pages = readdirSync('app', { recursive: true, encoding: 'utf8' })
      .filter((file) => /^(?!api\/|admin\/)[^[\]]+\/(page|layout)\.tsx$/.test(file))
      .filter((file) => !isNoindex(`/${file.replace(/\/(page|layout)\.tsx$/, '')}`) && /export const metadata/.test(readFileSync(`app/${file}`, 'utf8')));
    expect(pages.length).toBeGreaterThan(20);

    for (const file of pages) {
      const { metadata } = (await import(/* @vite-ignore */ resolve('app', file))) as { metadata: Metadata };
      const title = typeof metadata.title === 'string' ? metadata.title : (metadata.title as { default?: string; absolute?: string });
      if (file === 'briefings/nigeria-2026/page.tsx') {
        expect(title).toEqual({ absolute: 'Nigeria 2026 Humanitarian Security & Food Security Briefing | Help-Meet Shine Initiative (HMSI)' });
      } else {
        const ordinaryTitle = typeof title === 'string' ? title : title.default;
        expect(`${ordinaryTitle} | HMSI`.length, `${file} title length`).toBeLessThanOrEqual(65);
        expect(ordinaryTitle, `${file} repeats the brand the root layout adds`).not.toMatch(/\|/);
      }
      expect(metadata.description?.length, `${file} description length`).toBeLessThanOrEqual(165);
      expect([`${SITE_URL}/${file.replace(/\/(page|layout)\.tsx$/, '')}`, './'], `${file} canonical`).toContain(metadata.alternates?.canonical);
      expect(metadata.openGraph?.images, `${file} share image`).toHaveLength(1);
    }
  }, 30_000);

  it('cuts long descriptions at a word', () => {
    const text = summarize('Food packages reached families. '.repeat(20));
    expect(text.length).toBeLessThanOrEqual(155);
    expect(text).toMatch(/\w…$/);
    expect(pageMetadata({ title: 'T', description: 'D', path: '/x' }).twitter).toMatchObject({ card: 'summary_large_image' });
  });
});
