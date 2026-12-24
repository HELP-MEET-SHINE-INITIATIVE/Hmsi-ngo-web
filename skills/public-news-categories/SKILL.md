---
name: public-news-categories
description: Connect a public HMSI news category to a homepage feature without exposing editorial drafts or private fields.
---

# Public news categories

## Steps

1. The newsroom stores category labels on `news_articles`. Keep the canonical label and any legacy aliases in `lib/securityBriefing.ts` for the Security Briefing feature. Its public query must match case-insensitively and still require `status = published`.
2. The public `/api/news?scope=public&category=security-briefing` feed must not call the signed-in viewer lookup or select editor-only fields; the category is public even when a visitor is signed in. The homepage fetches a limit of one; the standalone page fetches up to 20 on the server and in the browser.
3. Publisher dispatches have a separate allowlist in `app/api/portal/news-submissions/route.ts` and a dropdown in `components/NewsSubmissionPortal.tsx`. Update both when adding an approved category; the administrator newsroom input is free text.
4. Do not present an empty service or a failed query as an actual briefing. Keep a permanent link and an honest empty/error message. Public briefing detail links use the existing `/news/[id]` route.
5. Keep a dedicated companion such as Nigeria 2026 beside the Security Briefing shortcut and in the homepage strip, outside the dynamic news state. It must remain visible when the feed is empty or unavailable; verify the link in both states.

## Checking

- `npx vitest run tests/security-briefing.test.ts` tests category aliases, published-only access, private-field exclusion, newest-first limits, and rendered homepage/page links.
- `npx vitest run tests/seo.test.ts` checks that the public page is in the sitemap and that ordinary news remains unchanged.
- In Playwright, verify the homepage hero and `#security-briefing` each link to `/briefings/nigeria-2026`, including an empty feed and a synthetic published article. The 375, 768 and 1440px checks passed with 44px targets; the layout audit also passed at 320, 1280 and 1366px.
