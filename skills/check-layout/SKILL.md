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
- Signed-in header: answer `**/api/portal/**` with `{ "profile": { "id": "1", "name": "Test", "email": "test@example.com", "role": "volunteer" } }`.
- Database content: without Supabase these sections are empty. Answer their `/api/...` requests with long titles.
- Dynamic `[id]` pages and `/admin` pages.

## Watch out for

- `overflow-x: clip` on `html, body` stops `scrollWidth` from exceeding the screen width, even when content sticks out. Compare element edges instead, as the script does.
- A fresh install has only the Open Sans font, so text is wider than with most system fonts.
- Many pages are written on one very long line. When editing, match the element's whole opening tag, then check `git diff --word-diff`.
- Some tests read source files as text (`tests/admin-navigation.test.mjs` reads `components/Navbar.tsx`), so run `npm test` after refactoring.

## Last run

2026-12-22, Node 22.22.3: every static public page at the eight default sizes.
