---
name: check-layout
description: Check the HMSI site's layout in a headless browser for cut-off content and wrapped header links or buttons. Use after changing the header, footer, hero or responsive classes.
---

# Check layout

## Steps

1. Build and serve the site from the repository root. Repeat after each edit.

   ```bash
   npm run build && npx next start -H 127.0.0.1 -p 3100
   ```

2. In a temporary folder outside the repository (these packages are not project dependencies):

   ```bash
   npm init -y && npm install @sparticuz/chromium playwright-core
   cp <repo>/skills/check-layout/audit.mjs .
   node audit.mjs /,/about     # optional second argument: sizes, e.g. 360x800,1280x720
   ```

   To check every static public page, pass the list this prints in the repository:

   ```bash
   find app -name page.tsx | sed 's#^app##;s#/page.tsx$##;s#^$#/#' | grep -v '\[\|^/admin' | paste -sd,
   ```

3. `all passed` means no cut-off text or buttons and no wrapped header links. Buttons with two-line labels are listed but do not fail. Look at screenshots too: the script does not detect overlap.

## Not covered by the script

Script these separately with Playwright:

- Open menus: each dropdown and the drawer stay on screen, close on Escape and outside click, and scroll on an 812x375 screen. Nothing (such as the cookie banner) may cover the last link.
- Role rooms and other pages that check the session on the server: answering `/api/...` in the browser is not enough, because the page redirects to `/login` first. Start the site with `SUPABASE_URL` pointing at a small local server that answers `/auth/v1/user` and `/rest/v1/<table>`, set `SUPABASE_SECRET_KEY` to any value, and add an `hmsi_portal_session` cookie in the format used by `portalCookie` in `tests/helpers/fakeSupabase.ts`.
- Signed-in header: answer `**/api/portal/**` with `{ "profile": { "id": "1", "name": "Test", "email": "test@example.com", "role": "volunteer" } }`.
- Database content: without Supabase these sections are empty. Answer their `/api/...` requests with long titles and one long link with no spaces.
- Larger text: in a CDP session call `Page.enable`, then `Page.setFontSizes` with `{ "fontSizes": { "standard": 24 } }`. Dismiss the cookie banner, then check the header and open the drawer.
- Homepage anchor links (`/#impact`, `/#start-here`). Sections above them render only once their data arrives, so answer the `/api/...` requests after about 1 second. With no data, or a slow answer, Chromium can hide a jump that stops short. Check that the target's top is 0 after a direct visit, after a menu click from another page and after a menu click while the homepage is loading. `components/KeepHashTargetInView.tsx` handles this.
- Dynamic `[id]` pages and `/admin` pages.

## Watch out for

- If Chromium stops with `libnspr4.so: cannot open shared object file`, unpack `node_modules/@sparticuz/chromium/bin/al2023.tar.br` (Brotli, then tar) and set `LD_LIBRARY_PATH` to its `lib` folder.
- A script that signs in or submits forms must drop `--disable-web-security` from `chromium.args` and use `http://localhost:3100`. With that flag the browser sends no `Origin` header, and some API routes then answer 403. They also reject a `127.0.0.1` origin.
- Never hide sideways overflow with `overflow-x: clip` or `hidden` on `html`, `body` or the header. Content that does not fit then cannot be reached at all. Fix the element that is too wide.
- Keep 320px in the sizes. Some headings only overflow below 360px.
- Text from the database needs `wrap-anywhere` where it is printed, or a long link sticks out. Search for every place that prints the field, including cards that receive it as a prop.
- To check that a style change moved nothing else, build the old code too, serve it on a second port, and compare every element's box.
- A fresh install has only the Open Sans font, so text is wider than with most system fonts.
- Many pages are written on one very long line. When editing, match the element's whole opening tag, then check `git diff --word-diff`.
- Some tests read source files as text (`tests/admin-navigation.test.mjs` reads `components/Navbar.tsx`), so run `npm test` after refactoring.

## Last run

2026-12-22, Node 22.22.3: every static public page at the nine default sizes.
2026-12-23: the volunteer room at 360px, and the admin Moderation view at 360px and 1280px.
