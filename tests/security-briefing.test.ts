import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase } from './helpers/fakeSupabase';

const mocks = vi.hoisted(() => ({ supabase: null as unknown, viewer: vi.fn(), identity: vi.fn() }));

vi.mock('../lib/supabaseAdmin', () => ({
  getSupabaseAdmin: () => mocks.supabase,
  hasSupabaseConfig: () => Boolean(mocks.supabase),
}));
vi.mock('../lib/newsletterAccess', () => ({
  getNewsletterViewer: mocks.viewer,
  getNewsletterViewerPayload: () => ({}),
}));
vi.mock('../lib/portalAuth', () => ({ getPortalIdentity: mocks.identity }));

import { GET as getNews } from '../app/api/news/route';
import { POST as submitDispatch } from '../app/api/portal/news-submissions/route';
import SecurityBriefingPage, { metadata } from '../app/security-briefing/page';
import SecurityBriefingFeed from '../components/SecurityBriefingFeed';
import { getPublishedSecurityBriefings } from '../lib/publicContent';
import { isSecurityBriefingCategory, SECURITY_BRIEFING_CATEGORIES, SECURITY_BRIEFING_CATEGORY, SECURITY_BRIEFING_QUERY } from '../lib/securityBriefing';

const base = { summary: 'Public safety information for readers.', body: 'Public briefing body.', image_url: null, author_name: 'HMSI News', author_email: 'editor@example.invalid', verification_notes: 'private editorial notes', published_at: '2026-12-02T10:00:00Z', created_at: '2026-12-01T10:00:00Z' };
const article = (id: string, category: string, status = 'published', published_at = base.published_at) => ({ ...base, id, headline: `Briefing ${id}`, category, status, published_at });
let database: ReturnType<typeof fakeSupabase>;

beforeEach(() => {
  database = fakeSupabase({ news_articles: [
    article('old', 'Security Briefing', 'published', '2026-12-01T10:00:00Z'),
    article('new', 'sECURITY bRIEFING', 'published', '2026-12-04T10:00:00Z'),
    article('alias', 'Security Update', 'published', '2026-12-03T10:00:00Z'),
    article('draft', 'Security Briefing', 'draft', '2026-12-06T10:00:00Z'),
    article('approved', 'Security Briefing', 'approved', '2026-12-05T10:00:00Z'),
    article('archived', 'Security Briefing', 'archived', '2026-12-07T10:00:00Z'),
    article('food', 'Food Security'),
    article('cyber', 'Cybersecurity'),
    article('policy', 'Security Policy'),
    article('general', 'HMSI news'),
  ] });
  mocks.supabase = database.client;
  mocks.viewer.mockResolvedValue({ email: 'admin@example.invalid', name: 'Admin', role: 'admin' });
});

afterEach(() => { vi.restoreAllMocks(); });

function request(query = '') { return new Request(`https://hmsi.test/api/news?${query}`); }

describe('public Security Briefing', () => {
  it('recognizes the canonical category and aliases, but not unrelated security subjects', () => {
    for (const category of SECURITY_BRIEFING_CATEGORIES) expect(isSecurityBriefingCategory(category)).toBe(true);
    expect(isSecurityBriefingCategory('  SECURITY   BRIEFING ')).toBe(true);
    for (const category of ['Food Security', 'Cybersecurity', 'Security Policy', 'HMSI news', null]) expect(isSecurityBriefingCategory(category)).toBe(false);
    expect(SECURITY_BRIEFING_CATEGORY).toBe('Security Briefing');
  });

  it('returns only published security news, newest first, and applies the limit after filtering', async () => {
    const all = await getPublishedSecurityBriefings();
    expect(all.map((item) => item.id)).toEqual(['new', 'alias', 'old']);
    expect(all[0]).not.toHaveProperty('author_email');
    expect(all[0]).not.toHaveProperty('verification_notes');
    expect((await getPublishedSecurityBriefings(1)).map((item) => item.id)).toEqual(['new']);
  });

  it('always uses the public feed for the category, even if an administrator is signed in', async () => {
    const response = await getNews(request(`category=${SECURITY_BRIEFING_QUERY}&limit=1`));
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.viewerRole).toBe('public');
    expect(result.articles.map((item: { id: string }) => item.id)).toEqual(['new']);
    expect(result.articles[0]).not.toHaveProperty('author_email');
    expect(result.articles[0]).not.toHaveProperty('verification_notes');
    expect(mocks.viewer).not.toHaveBeenCalled();
    expect((await (await getNews(request(`scope=public&category=${SECURITY_BRIEFING_QUERY}`))).json()).articles.map((item: { id: string }) => item.id)).toEqual(['new', 'alias', 'old']);
  });

  it('returns an empty public result for an unrelated article ID and keeps the ordinary newsroom unchanged', async () => {
    const filtered = await (await getNews(request(`category=${SECURITY_BRIEFING_QUERY}&id=general`))).json();
    expect(filtered.articles).toEqual([]);
    const ordinary = await (await getNews(request('scope=public'))).json();
    expect(ordinary.articles.map((item: { id: string }) => item.id)).toContain('general');
    expect(ordinary.articles.map((item: { id: string }) => item.id)).not.toContain('draft');
  });

  it('lets an approved publisher submit the canonical category without publishing it directly', async () => {
    mocks.identity.mockResolvedValue({ email: 'publisher@example.invalid', name: 'Publisher', role: 'volunteer', publisherRole: 'independent_field_reporter' });
    const payload = { headline: 'A public safety update', summary: 'A factual public safety update for editorial review.', body: 'This is a sufficiently long synthetic public safety dispatch for the editorial review workflow.', category: SECURITY_BRIEFING_CATEGORY };
    const submit = (category: string) => submitDispatch(new Request('https://hmsi.test/api/portal/news-submissions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, category }) }));
    expect((await submit('Security Policy')).status).toBe(400);
    const response = await submit(SECURITY_BRIEFING_CATEGORY);
    expect(response.status).toBe(201);
    const result = await response.json();
    expect(result.article.status).toBe('pending_editorial_review');
    expect(database.tables.news_articles.find((item) => item.id === result.article.id)?.category).toBe(SECURITY_BRIEFING_CATEGORY);
    expect(database.tables.news_approval_events[0].action).toBe('submitted');
  });

  it('reports service failures without treating them as empty news', async () => {
    database.broken.add('news_articles');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(getPublishedSecurityBriefings()).rejects.toThrow('Security briefings could not be loaded');
    const response = await getNews(request(`category=${SECURITY_BRIEFING_QUERY}`));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'News is temporarily unavailable.' });
  });

  it('renders a homepage shortcut and a direct latest-article link without fake news', () => {
    const html = renderToStaticMarkup(createElement(SecurityBriefingFeed, { initialArticles: [article('new', SECURITY_BRIEFING_CATEGORY)] }));
    expect(html).toContain('id="security-briefing"');
    expect(html).toContain('href="/security-briefing"');
    expect(html).toContain('href="/briefings/nigeria-2026"');
    expect(html).toContain('Nigeria 2026 Briefing');
    expect(html).toContain('href="/news/new"');
    expect(html).toContain('Briefing new');
    const empty = renderToStaticMarkup(createElement(SecurityBriefingFeed, { initialArticles: [] }));
    expect(empty).toContain('href="/briefings/nigeria-2026"');
    expect(empty).toContain('Nigeria 2026 Briefing');
    expect(empty).toContain('No published security briefings are available right now.');
    expect(empty).not.toContain('/news/');
  });

  it('gives the dedicated page metadata and server-rendered published links', async () => {
    expect(metadata).toMatchObject({ title: 'Security Briefing', alternates: { canonical: 'https://www.hmsi.org.ng/security-briefing' } });
    const html = renderToStaticMarkup(await SecurityBriefingPage());
    expect(html).toContain('Security Briefing');
    expect(html).toContain('href="/news/new"');
    expect(html).toContain('href="/news/alias"');
    expect(html).toContain('href="/safeguarding"');
    expect(html).not.toContain('Briefing draft');
    expect(html).not.toContain('Briefing general');
  });
});
