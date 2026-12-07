# HMSI Website Production Deployment Guide

## Scope

This guide covers publishing the current HMSI website changes to `https://www.hmsi.org.ng`, including the qualified SAM.gov UEI in organization structured data and the shared public compliance badge.

**Current release source:** `preview/fundraiser-contact-tin-scuml-20261124`

**Current repository state:** preview-only. No production deployment, production database mutation, Supabase migration application, or production promotion is authorized by this guide.

**Important compliance wording:** HMSI’s SAM.gov UEI is `T9BAZ4LKK2E3`. The UEI is assigned, but full SAM.gov entity registration has not yet been completed. Do not describe the organization as fully SAM.gov registered, federally eligible, awarded a grant, or tax-exempt unless separately verified and approved.

---

## 1. Release responsibilities and authorization

### Required roles

- **Release owner:** confirms the intended commit, release scope, and production timing.
- **HMSI authorized approver:** explicitly authorizes production promotion after preview evidence is available.
- **Technical verifier:** records test, build, preview, browser, metadata, and monitoring results.
- **Operations owner:** monitors the site and scheduled routes after release and coordinates rollback or forward-fix decisions.

### Authorization rule

Production promotion must not occur solely because the build passes or because a preview URL exists. Obtain explicit authorization for this specific production release after the preview has been inspected. If preview evidence is incomplete, stop at the preview stage.

Do not apply Supabase migrations, change production environment variables, alter production data, or perform destructive admin actions as part of this release unless separately authorized and documented.

---

## 2. Pre-release source and configuration checks

Run these checks from the repository root:

```bash
cd /tmp/hmsi-preview

git status --short
git branch --show-current
git log -1 --oneline
git diff --check
```

Confirm all of the following:

- The expected repository is `HELP-MEET-SHINE-INITIATIVE/Hmsi-ngo-web`.
- The intended branch and commit are recorded in the release report.
- No unrelated changes are included.
- `tests/admin-input-validation.integration.test.ts` remains untouched and unmodified.
- No secrets, tokens, private fundraiser contacts, database exports, or local environment files are committed.
- `next.config.mjs`, `vercel.json`, Node.js version settings, image configuration, and cron declarations have been reviewed.
- The Vercel project, team, target environment, and production domain are unambiguous before any deployment command is run.

Review the production environment configuration in Vercel without printing secret values. Confirm that required public and server-only variables exist for the intended environment. Never paste secret values into the release report or terminal transcript.

For this UEI-only website change, no database migration is required. If a later release includes a migration, review its ordering, idempotency, RLS/policy impact, rollback or forward-fix plan, and intended Supabase environment before deployment.

---

## 3. Local verification gate

Run the complete project checks and record the exact result of every command:

```bash
npm run lint
npm test
npm run test:vitest
npm run test:semgrep
npm run content:dates:check
npm run build
```

Also run the targeted static regression check if it is available in the branch:

```bash
node --test tests/admin-permanent-deletion.test.mjs
```

Expected outcome:

- No TypeScript or build errors.
- No lint errors. Existing warnings must be listed separately rather than silently ignored.
- All tracked tests pass, or any inherited/unrelated failure is documented as a blocker or known exception.
- Semgrep-sensitive-header checks pass.
- Content-date validation passes without changing publication history.
- The production build completes successfully.

If any required command cannot run because credentials, external services, or repository dependencies are unavailable, mark it **blocked**. Do not mark it passed by assumption.

---

## 4. UEI and structured-data verification before deployment

Verify the source files contain the same qualified compliance language:

```bash
grep -n "T9BAZ4LKK2E3\|full SAM.gov entity registration not yet completed" \
  app/layout.tsx \
  lib/seoContent.ts \
  components/ComplianceBadge.tsx
```

Confirm that:

- `app/layout.tsx` emits the organization JSON-LD through the root layout.
- `lib/seoContent.ts` contains the reusable organization schema used by relevant programme, news, and field-story routes.
- `components/ComplianceBadge.tsx` displays the UEI and qualified non-registration wording.
- `components/Footer.tsx` imports and renders the shared badge.
- The organization name, website, CAC number, TIN, SCUML reference, and address match the approved HMSI records.
- No wording implies full SAM.gov registration or federal eligibility.

Do not expose private fundraiser creator email, phone, or location data in organization schema, public pages, RSS, analytics events, or error responses.

---

## 5. Preview deployment gate

Create a Vercel preview deployment through the repository’s approved Vercel workflow or authorized Vercel integration. Record:

- Preview deployment URL.
- Vercel deployment ID.
- Git commit SHA.
- Vercel project and team.
- Deployment start and completion times.
- Build result and any warnings.

Do not promote the preview yet.

### Preview browser checks

Using the preview URL, check representative public routes on desktop and mobile widths:

- `/`
- `/about`
- `/programmes`
- `/programmes/project-feed-a-home`
- `/field-stories`
- `/stories`
- `/contact`
- `/volunteer`
- `/donate`
- `/fundraise`
- `/privacy`
- `/terms`
- `/disclaimer`
- `/robots.txt`
- `/sitemap.xml`
- `/rss.xml`

For each applicable public page, verify:

- The page loads with HTTP 200 and no blocking console errors.
- The standard public footer displays the compliance badge where that footer is designed to appear.
- The badge displays `T9BAZ4LKK2E3` and the qualified wording that full SAM.gov registration is not yet completed.
- Navigation, headings, CTA buttons, keyboard focus, color contrast, and mobile layout remain usable.
- No private creator contact information is present in visible HTML, page data, JSON responses, RSS, or structured data.
- Canonical URLs, Open Graph metadata, titles, descriptions, and dates are correct.

Protected admin, authentication, account, portal, and utility pages may intentionally omit the public footer. Confirm that this is expected and that the root organization JSON-LD remains present where the framework renders the root layout.

### Preview source and response checks

Use a preview host substituted for `<PREVIEW_URL>`:

```bash
curl -fsSL "<PREVIEW_URL>/" > /tmp/hmsi-preview-home.html
curl -fsSL "<PREVIEW_URL>/about" > /tmp/hmsi-preview-about.html
curl -fsSL "<PREVIEW_URL>/programmes/project-feed-a-home" > /tmp/hmsi-preview-programme.html
curl -fsSL "<PREVIEW_URL>/field-stories" > /tmp/hmsi-preview-stories.html
curl -fsSL "<PREVIEW_URL>/rss.xml" > /tmp/hmsi-preview-rss.xml

for file in /tmp/hmsi-preview-home.html \
            /tmp/hmsi-preview-about.html \
            /tmp/hmsi-preview-programme.html \
            /tmp/hmsi-preview-stories.html; do
  grep -q "T9BAZ4LKK2E3" "$file"
  grep -q "full SAM.gov entity registration not yet completed" "$file"
done

grep -q "application/rss+xml" /tmp/hmsi-preview-home.html
head -n 5 /tmp/hmsi-preview-rss.xml
```

For a stronger route audit, inspect the rendered HTML with a browser or HTML parser and validate every JSON-LD block as JSON. Confirm the organization object has the qualified UEI identifier and that no malformed script block is emitted.

### Preview acceptance decision

Record one of:

- **PASS:** all required checks pass and evidence is attached to the release report.
- **BLOCKED:** a required route, metadata field, badge, privacy check, or build check cannot be verified.
- **FAIL:** a regression is found; do not promote until fixed and re-verified.

---

## 6. Production promotion gate

Before promotion, confirm all of the following:

- The exact preview deployment passed the acceptance checks.
- The release commit SHA is recorded.
- The production domain is `https://www.hmsi.org.ng`.
- The authorized Vercel team/project is selected.
- Required production environment variables are present without exposing values.
- Any required database migration has been separately reviewed and applied to the correct environment, or the release explicitly requires none.
- A rollback or forward-fix plan is written.
- Monitoring ownership and the post-release check window are assigned.
- An authorized HMSI user has explicitly approved promotion of this release to production.

Only after these conditions are satisfied should the authorized operator use the Vercel project’s **Promote to Production** action or the organization’s approved deployment workflow.

Do not use production smoke tests that submit real donations, real fundraising campaigns, real volunteer applications, bulk email, or destructive admin deletion actions.

---

## 7. Immediate post-production verification

Within the agreed release window, verify the canonical domain:

```bash
curl -I https://www.hmsi.org.ng/
curl -fsSL https://www.hmsi.org.ng/ > /tmp/hmsi-production-home.html
curl -fsSL https://www.hmsi.org.ng/about > /tmp/hmsi-production-about.html
curl -fsSL https://www.hmsi.org.ng/programmes/project-feed-a-home > /tmp/hmsi-production-programme.html
curl -fsSL https://www.hmsi.org.ng/rss.xml > /tmp/hmsi-production-rss.xml
```

Confirm:

- The response is from the new production deployment.
- Homepage, primary navigation, legal pages, programme pages, field stories, and contact/volunteer routes load successfully.
- The UEI appears as `T9BAZ4LKK2E3` in the organization structured data.
- The qualified wording remains intact.
- The visible compliance badge appears on standard public-footer pages.
- `robots.txt`, `sitemap.xml`, and `rss.xml` return valid content.
- No private fundraiser contact details appear in public HTML, JSON, RSS, or network responses.
- No new browser console errors or critical failed requests are present.
- Vercel runtime and function logs show no release-related errors.

Search engines may take time to recrawl pages. Do not treat immediate absence from a search result as a deployment failure.

---

## 8. Search and indexing follow-up

After the production URL is confirmed:

1. Open Google Search Console for `https://www.hmsi.org.ng`.
2. Inspect the homepage and a representative programme and field-story URL.
3. Use **Test Live URL** to confirm Google can fetch the pages.
4. Inspect the sitemap status and confirm the current sitemap is accepted.
5. Monitor Enhancements and structured-data reports for parsing errors.
6. Monitor Page Indexing for crawl or canonicalization changes.
7. Do not request bulk indexing for every page. Request indexing only for important changed public URLs when appropriate.
8. Record any warnings separately from errors; a valid Organization schema does not guarantee a rich result.

For RSS or LinkedIn integration, verify the production feed URL is exactly:

```text
https://www.hmsi.org.ng/rss.xml
```

---

## 9. Scheduled-job and operations checks

The repository declares Vercel cron routes in `vercel.json`. After release:

- Confirm cron registration in the intended Vercel project and plan.
- Distinguish registered schedules from successful executions.
- Review execution logs during the next expected run window.
- Confirm failures do not expose secrets or personal contact data.
- Do not manually trigger destructive retention or cleanup jobs as a deployment smoke test.

The current project ledger still records passive production checks as pending. Close those items only after observing the canonical production routes and relevant logs.

---

## 10. Rollback and incident response

If a release causes a material outage, privacy exposure, broken navigation, invalid structured data, or repeated runtime errors:

1. Stop further promotion or configuration changes.
2. Preserve the deployment ID, commit SHA, timestamps, affected routes, and sanitized logs.
3. Determine whether the issue is best handled by reverting to the last known-good Vercel deployment or by issuing a forward fix.
4. Do not delete production data to hide a deployment problem.
5. If private data may have been exposed, restrict the affected route, rotate relevant secrets if indicated, preserve evidence, and escalate to the authorized HMSI security owner.
6. Re-run the full local and preview gates before another production promotion.
7. Record the incident and final resolution in the release report.

---

## 11. Release report template

Copy this section into the release record after the release:

```text
Release name: HMSI UEI and Compliance Badge update
Repository: HELP-MEET-SHINE-INITIATIVE/Hmsi-ngo-web
Branch:
Commit SHA:
Vercel project/team:
Preview URL:
Preview deployment ID:
Production deployment ID:
Production URL: https://www.hmsi.org.ng
Release owner:
Authorized approver:
Authorization timestamp:

Local verification:
- npm run lint: PASS / FAIL / BLOCKED
- npm test: PASS / FAIL / BLOCKED
- npm run test:vitest: PASS / FAIL / BLOCKED
- npm run test:semgrep: PASS / FAIL / BLOCKED
- npm run content:dates:check: PASS / FAIL / BLOCKED
- npm run build: PASS / FAIL / BLOCKED
- git diff --check: PASS / FAIL / BLOCKED

Preview verification:
- Organization JSON-LD: PASS / FAIL / BLOCKED
- UEI qualification wording: PASS / FAIL / BLOCKED
- ComplianceBadge on public-footer pages: PASS / FAIL / BLOCKED
- Public privacy/non-exposure checks: PASS / FAIL / BLOCKED
- Navigation, accessibility, and mobile checks: PASS / FAIL / BLOCKED
- robots.txt, sitemap.xml, rss.xml: PASS / FAIL / BLOCKED

Production verification:
- Canonical homepage and route smoke checks:
- Vercel deployment/runtime logs:
- Google Search Console follow-up:
- Cron registration/execution monitoring:

Known warnings or inherited failures:
Rollback or forward-fix plan:
Final status: RELEASED / HELD / ROLLED BACK / BLOCKED
```

Never include passwords, API keys, session cookies, private fundraiser contact values, or full customer records in this report.

---

## Final release rule

The changes are ready for production only when the local checks pass, the preview has been independently verified, the release report contains evidence, and an authorized HMSI user explicitly approves production promotion. Until then, the canonical domain must be described as serving the prior production deployment.
