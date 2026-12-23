---
name: seo-metadata
description: Page titles, share previews, noindex, sitemap, robots and 404s on the HMSI website. Use when adding or changing a public page or any of these.
---

# Page metadata and search visibility

## Adding a page

- **Public page:** use `pageMetadata()` from `lib/seo.ts` with a title **without** "HMSI" (the root layout adds ` | HMSI`), and add the path to `PUBLIC_PAGES` in `app/sitemap.ts`. A client component cannot export metadata, so put it in a `layout.tsx` beside the page.
- **Private or test page:** add the path to `NOINDEX_PATHS` in `next.config.mjs` and keep it out of the sitemap. Do not block it in `app/robots.ts`: a crawler that may not open a page never sees its noindex.
- **Page that shows a database record:** load it on the server with `lib/publicContent.ts` and pass it to the client component as `initial…` props. Call `notFound()` only when the result is `null`. `undefined` means the database is down, and a 404 then would tell Google the page is gone.

## Traps

- Next.js replaces `openGraph`, `twitter` and `alternates` as whole objects. A page that sets only `openGraph.title` loses the share image.
- A layout with a plain string title removes the title template from the pages below it. Repeat it: `title: { default, template }`.
- A fixed canonical in a layout makes every page below it claim to be that page. Use `canonical: './'`.
- Text rendered on the server must match the browser: pass `'en-NG'` to `toLocaleString` and `timeZone: 'Africa/Lagos'` to dates.
- Choosing between two column lists inside Supabase `.select(...)` breaks its type inference. `npm run build` fails, but lint does not.
- `/news` and `/opportunities` are rebuilt at most once a minute, so new records can take a minute or more to appear in the page source.
- Cloudflare adds its own block to the live `/robots.txt`. It is not in this repository.

## Checking

1. `npx vitest run tests/seo.test.ts` covers titles, canonicals, share images, 404s, the sitemap and the public feeds.
2. After `npm run build && npx next start`, look at the raw HTML with `curl`, not only the browser. An unknown id must return status 404.
3. Without a database, stories and news are empty. To see real pages, point `SUPABASE_URL` at a small local server that answers `/rest/v1/<table>`, and run it on a copy of `.next`, because the pages it builds are written there.
4. For a real browser, `@sparticuz/chromium` with `puppeteer-core` installs from npm (keep it outside the repository). Set `AWS_LAMBDA_FUNCTION_NAME=x` and `AWS_EXECUTION_ENV=AWS_Lambda_nodejs22.x` so it unpacks the system libraries it needs.
