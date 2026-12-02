# HMSI Open Omnichannel Communication Gateway & Admin Inbox

## Implemented

The HMSI repository now contains an additive omnichannel communication layer. Public and partner messages are normalized into private `inbox_threads` and `inbox_messages` records, with trust labels that distinguish verified partners, standard web/email sources, and unverified external traffic. Raw partner API keys are never stored; the database stores only a SHA-256 hash and a display prefix. Outbound attempts are recorded in `inbox_delivery_logs`.

The protected admin workspace is available at `/admin/communications`. It provides queue filters, channel and trust labels, sender search, chronological message timelines, spam/archive/open actions, a destination banner before a reply is sent, partner API key creation/revocation, and one-time display of newly created credentials. The page uses the existing signed HMSI admin cookie and the route handlers use server-side Supabase access only.

Public integrations are documented at `/developers`. The public contact page now also exposes the reusable `OmnichannelContactWidget`, which supports email, WhatsApp, and web-session reply preferences and includes a honeypot. Existing `/api/contact` behavior is retained for compatibility.

## Routes

- `POST /api/v1/inbox/ingest`: public or verified-partner JSON ingestion. Payloads are capped at 100 KB. Verified keys receive `verified_partner` trust and bypass the stricter unauthenticated rate limit.
- `POST /api/v1/inbox/webhooks/email`: HMAC-protected inbound email JSON webhook. It accepts provider-normalized fields and parses `Message-ID`, `In-Reply-To`, `References`, sender, subject, and text/HTML body.
- `POST /api/v1/inbox/web-contact`: public web form ingestion with honeypot and source/sender sliding-window limits.
- `POST /api/v1/inbox/threads/[id]/reply`: authenticated admin reply router. Email replies include `In-Reply-To` and `References` headers; open-webhook replies are signed HMAC-SHA256 callbacks after HTTPS/DNS private-network checks; WhatsApp and social channels use configuration-aware adapters.
- `POST /api/v1/inbox/messages/[id]/retry`: authenticated, bounded retry for failed delivery records.
- `GET/PATCH /api/admin/inbox/threads`: protected thread list and status actions.
- `GET/POST/DELETE /api/admin/inbox/keys`: protected partner-key management.

## Supabase migration

Apply `supabase/omnichannel_inbox_patch.sql` after the existing HMSI schema. It is additive and creates the four requested tables, constraints, indexes, and fail-closed client RLS policies. The application accesses these tables with the server-only Supabase service role after independently checking the HMSI admin cookie. Do not expose the service-role key to the browser. Confirm the migration in Supabase before enabling inbox routes in a deployed environment.

## Required environment variables

Set these server-side in Vercel Preview and Production only after the migration is applied:

```text
INBOX_EMAIL_WEBHOOK_SECRET=<long random secret for the inbound email webhook>
INBOX_WEBHOOK_SECRET=<long random secret for outbound callback signing>
RESEND_API_KEY=<existing verified HMSI Resend key for email replies>
```

Provider adapter variables are documented in `.env.example`. WhatsApp Business Cloud, Telegram Bot API, and Meta Graph adapters intentionally remain disabled until HMSI supplies and approves provider credentials, webhook verification, privacy terms, and operational ownership.

## Security and privacy controls

The normalizer strips scripts and HTML, removes control characters, bounds sender/subject/body fields, validates email addresses, and derives deterministic thread keys from email reply headers or channel/sender identity. Unauthenticated traffic is rate-limited by source and sender; verified partner requests are still payload-capped. Open-webhook replies require HTTPS, reject credentials and unsafe ports, resolve DNS, and reject loopback, link-local, RFC1918, IPv6 private, and localhost destinations. Callback signatures are computed over the exact raw JSON body.

Inbox data is private operational information. Do not add inbox tables to public Supabase projections, analytics payloads, RSS, sitemap, or client-side data loaders. Do not send passwords, payment details, safeguarding case files, or unnecessary personal data through the public gateway.

## Verification performed

- `npx vitest run tests/inbox-normalizer.test.ts --config vitest.config.ts`: 4 passed.
- `npx tsc --noEmit`: passed.
- `npm run lint`: 0 errors; 9 pre-existing warnings remain outside this change.
- `npm run content:dates:check`: passed.
- `npm run test:semgrep`: 3 passed.
- `npm test`: 203 passed.
- `npm run build`: passed and emitted all new routes.
- Full `npm run test:vitest`: the intentionally preserved inherited `tests/admin-input-validation.integration.test.ts` still has 9 failures; no file or assertion in that inherited test was changed for this work.

## Release sequence

1. Review the migration and apply it in the intended Supabase project.
2. Add the three required server-side variables and keep provider-specific variables unset until approved.
3. Deploy the exact commit to a Vercel Preview.
4. Verify `/developers`, `/contact`, and anonymous `POST /api/v1/inbox/ingest` behavior without sending real personal data. Verify unauthenticated admin API calls return 401.
5. Log into `/hmsi-control`, open `/admin/communications`, create a disposable partner key, and immediately remove the test key after verification.
6. Configure the inbound email provider to sign requests with `INBOX_EMAIL_WEBHOOK_SECRET` and route HMSI-owned addresses only.
7. Promote to production only after preview verification and migration confirmation. Keep a rollback path to the previous deployment and revoke any test credentials.
