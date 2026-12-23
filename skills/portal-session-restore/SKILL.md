---
name: portal-session-restore
description: Diagnose and fix portal users being sent to /login after about an hour, and tell a real wrong password apart from a Supabase outage at sign-in.
---

# Portal session restore

## When to use it

- A worker, volunteer or member signs in, then is sent back to `/login` when they reopen or refresh a portal page later (especially after about an hour), even though they never signed out.
- Sign-in says "invalid credentials" for people who are sure their password is correct.

## How the session works

- `lib/portalAuth.ts` stores the Supabase access token (lasts ~1 hour) and refresh token in the 7-day `hmsi_portal_session` cookie.
- `getPortalIdentity()` only validates the access token. When it expires it returns `null`, even though the refresh token is still valid.
- Server Component pages cannot set cookies, so they cannot rotate the session themselves. They must not redirect straight to `/login` when `hasRenewablePortalSession(request)` is true (unexpired cookie holding a refresh token).
- Instead render `components/PortalSessionRestore` with `to` set to the requested path. It calls the shared `renewPortalSession()` (`POST /api/portal/auth/refresh`, which sets the new cookie), then returns to that path. A 401 there really is the end of the session; a 503 is temporary and must not sign the person out.
- Client code must renew through `renewPortalSession()`/`portalFetch()` in `lib/portalFetch.ts`, never a private `fetch('/api/portal/auth/refresh')`: refresh tokens rotate, and two overlapping renewals can clear a good cookie.
- `lib/auth.tsx` renews on mount only when the non-secret `hmsi_portal_signed_in` hint cookie is present, so anonymous public-page visitors do not trigger renewal requests.
- `PortalAuthUnavailableError` means "try again later" (missing config, Supabase 429/5xx, failed profile lookup). Only a genuine credential/approval rejection is a 401 at `POST /api/portal/auth/login`.

## Check it worked

On 2026-12-23, with no Supabase env configured locally:

```bash
# cookie value: base64url(JSON {accessToken, refreshToken, exp: now+3600})
curl -H "Cookie: hmsi_portal_session=$VALUE" http://localhost:3000/portal/worker
# -> 200 with the PortalSessionRestore page, not a redirect to /login
curl http://localhost:3000/portal/worker
# -> 307 to /login
```

- `npm run test:vitest` — `tests/portal-login-session.test.ts` covers `hasRenewablePortalSession` and the login 401-vs-503 split.
- `npm test`, `npm run lint`, `npm run build`, `npx tsc --noEmit`.

## Watch out for

- Text-search tests in `tests/*.test.mjs` pin some of these lines (for example `identity.role !== 'worker'` in the role pages and the refresh path in `lib/portalFetch.ts`). Move code only with the assertion.
- `next dev` rewrites `AGENTS.md` with agent-rule blocks; revert that generated block instead of committing it.
- A renewable cookie only proves a sign-in once existed. Never render identity-bearing data from it — the restore page renders no portal data, and every API route still checks the fresh access token.
