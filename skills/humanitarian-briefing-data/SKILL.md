---
name: humanitarian-briefing-data
description: Build source-linked humanitarian maps, charts and RSS without merging separate reference windows or confusing local delivery with national figures.
---

# Humanitarian briefing data

## When to use

Adding a dedicated public briefing with externally sourced metrics, a Nigeria risk map, charts, local programme CTAs or RSS.

## Steps

1. Keep each figure’s scope, window, publication date and source in `lib/nigeriaBriefing.ts`. Distinguish observations from projections and explicitly mark supplied/unverified data; do not silently replace it or add figures across scopes/windows. The December HAPI snapshot is not a complete month, and the Lake Chad Nigeria component is not the four-country total.
2. Keep Edo operational targets separate from national humanitarian figures. Treat `₦45M` / 150 households as a rolling tranche target, not reported reach; label 4.7M national IDPs as supplied if its IOM round cannot be confirmed.
3. Use `scripts/generate-nigeria-map.py` to regenerate `lib/nigeriaMapPaths.json` from the MIT-licensed `dev-inately/nigeria-data` state geometry (36 states plus FCT); retain `public/licenses/nigeria-state-boundaries.txt`. The script accepts a local dataset path or downloads the public archive. The separate `temikeezy/nigeria-geojson-data` dataset contains LGA/ward point locations, not state polygons.
4. Provide a keyboard/touch alternative to SVG state hover (six region buttons) and exact risk-filter labels. Keep stat-card anchors tied to source/date sections and link chart footers to the same sections. Use a static RSS item with a stable GUID and escaped XML, and an absolute page title when the requested title already includes the brand.
5. Run `npm run test:vitest`, `npm run build`, then `node /tmp/hmsi-browser-check/audit.mjs /briefings/nigeria-2026 375x812,768x1024,1280x720,1366x768,1440x900`. Check map hover/click/filter, chart toggles, stat anchors, mobile nav and RSS separately in Playwright; test `scrollWidth <= clientWidth` and clickable targets at 375px.

## Last checked

The 37-state geometry was generated (25,852 bytes), and the page/RSS routes compiled in a production build. The December HAPI snapshot, ACAPS and OCHA food windows and UNHCR Nigeria-component displacement figure were checked against their public source pages. The 4.7M national figure was not independently verified and remains explicitly supplied/unverified. Playwright passed map hover/click, all filters, chart controls, stat anchors, mobile/desktop navigation, RSS, sitemap and the ₦165,000 donation prefill; the layout audit passed at 320, 375, 768, 1280, 1366, 1440 and 1920px, with 44px targets checked at 375 and 768px. Vitest: 122 passed; Node: 192 passed, 2 skipped (Semgrep unavailable); lint: 0 errors, 8 baseline warnings.
