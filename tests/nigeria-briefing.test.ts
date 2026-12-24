import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import NigeriaBriefing from '../components/NigeriaBriefing';
import { GET as getRss } from '../app/rss.xml/route';
import { metadata } from '../app/briefings/nigeria-2026/page';
import mapData from '../lib/nigeriaMapPaths.json';
import { conflictSeries, displacementSeries, foodSeries, governanceDisclaimer, NIGERIA_BRIEFING_DESCRIPTION, NIGERIA_BRIEFING_PATH, NIGERIA_BRIEFING_TITLE, regionForState, regions, riskTiers, snapshots } from '../lib/nigeriaBriefing';
import { SITE_URL } from '../lib/seo';

const html = () => renderToStaticMarkup(createElement(NigeriaBriefing));

describe('Nigeria 2026 public briefing', () => {
  it('uses the exact title, canonical, share title and RSS discovery', () => {
    expect(metadata.title).toEqual({ absolute: NIGERIA_BRIEFING_TITLE });
    expect(NIGERIA_BRIEFING_TITLE).toBe('Nigeria 2026 Humanitarian Security & Food Security Briefing | Help-Meet Shine Initiative (HMSI)');
    expect(metadata.alternates).toMatchObject({ canonical: `${SITE_URL}${NIGERIA_BRIEFING_PATH}`, types: { 'application/rss+xml': `${SITE_URL}/rss.xml` } });
    expect(metadata.openGraph).toMatchObject({ title: NIGERIA_BRIEFING_TITLE, url: `${SITE_URL}${NIGERIA_BRIEFING_PATH}`, images: [{ url: `${SITE_URL}/opengraph-image.jpg` }] });
    expect(metadata.twitter).toMatchObject({ title: NIGERIA_BRIEFING_TITLE });
  });

  it('keeps the four cards distinct and preserves separate reference windows and scopes', () => {
    const rendered = html();
    expect((rendered.match(/class="nb-stat nb-stat--/g) || [])).toHaveLength(4);
    for (const id of ['source-conflict', 'source-hunger', 'source-bay', 'source-displacement']) expect(rendered).toContain(`href="#${id}"`);
    expect(snapshots.map((item) => item.value)).toEqual(['221', '34.7M', '5.8M', '4.7M', '2.37M']);
    expect(snapshots[0]).toMatchObject({ secondary: '403', window: 'December 2026' });
    expect(snapshots[1].window).toBe('June–August 2026');
    expect(snapshots[2].window).toBe('June–September 2026');
    expect(snapshots[3].description).toMatch(/supplied.*not independently confirmed/i);
    expect(snapshots[4].description).toMatch(/Nigeria component.*not the entire four-country basin total/i);
    expect(rendered).toContain(governanceDisclaimer);
  });

  it('includes all 36 states and FCT once, and highlights Edo separately', () => {
    expect(mapData.states).toHaveLength(37);
    expect(new Set(mapData.states.map((state) => state.name)).size).toBe(37);
    for (const state of mapData.states) {
      expect(state.path).toMatch(/^M.+Z$/);
      expect(regions.some((region) => region.states.includes(state.name))).toBe(true);
    }
    expect(regionForState('Edo')).toBe('edo');
    expect(regionForState('Borno')).toBe('north-east');
    expect(regionForState('Zamfara')).toBe('north-west');
    expect(regionForState('Benue')).toBe('middle-belt');
    expect(regionForState('Rivers')).toBe('south-south');
    expect(regionForState('Enugu')).toBe('south-east');
    expect(mapData.beninCity).toEqual([182, 451.3]);
    expect(regions.find((region) => region.id === 'edo')?.tier).toBe('safe');
    expect(riskTiers.safe.filter).toBe('Safe / Lower-Risk Operations (Edo State Hub)');
    expect(html()).toMatch(/<button[^>]*aria-pressed="true"[^>]*>Edo State/);
  });

  it('renders separate chart series and attributed source dates, without adding them', () => {
    expect(conflictSeries.map((item) => [item.incidents, item.fatalities])).toEqual([[7637, 15402], [221, 403]]);
    expect(foodSeries.map((item) => item.value)).toEqual([34.7, 5.8]);
    expect(displacementSeries.map((item) => item.value)).toEqual([4.7, 2.37]);
    expect(html()).toContain('7,637');
    expect(html()).toContain('15,402');
    expect(html()).toContain('1 Dec 2025–30 Nov 2026');
    expect(html()).toContain('21 Dec 2026');
    expect(html()).toContain('1 November 2026');
    expect(html()).toContain('not additive');
  });

  it('links household support, volunteering, partner PDF and RSS, and keeps Edo targets separate', () => {
    const rendered = html();
    expect(rendered).toContain('href="/donate?amount=165000"');
    expect(rendered).toContain('href="/volunteer"');
    expect(rendered).toContain('href="mailto:contact@hmsi.org.ng"');
    expect(rendered).toContain('href="/rss.xml"');
    expect(rendered).toContain('₦45M for 150 households | ₦165,000 unit activation in Edo State');
    expect(rendered).toContain('Targets are not reported delivery totals.');
    expect(rendered).toContain('CAC/IT/NO 125103 | SCUML SC 121406403 | SAM.gov UEI T9BAZ4LKK2E3 | NCAGE SUBT7 | contact@hmsi.org.ng');
  });

  it('publishes a valid, escaped RSS item for the dedicated briefing', async () => {
    const response = getRss();
    expect(response.headers.get('Content-Type')).toBe('application/rss+xml; charset=utf-8');
    const xml = await response.text();
    expect(xml).toContain('<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">');
    expect(xml).toContain(`<link>${SITE_URL}${NIGERIA_BRIEFING_PATH}</link>`);
    expect(xml).toContain(`<guid isPermaLink="true">${SITE_URL}${NIGERIA_BRIEFING_PATH}</guid>`);
    expect(xml).toContain(NIGERIA_BRIEFING_TITLE.replace('&', '&amp;'));
    expect(xml).toContain(NIGERIA_BRIEFING_DESCRIPTION);
    expect(xml).toContain('<pubDate>Thu, 24 Dec 2026 00:00:00 GMT</pubDate>');
    expect(xml).not.toContain('& Food');
  });
});
