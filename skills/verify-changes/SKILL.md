---
name: verify-changes
description: Install, lint, test and build the HMSI website. Use before opening a pull request.
---

# Verify changes

## Steps

Run from the repository root:

```bash
npm ci --legacy-peer-deps
npm run lint
npm test
npm run test:vitest
npm audit --omit=dev --audit-level=high
npm run build
git diff --check
```

## Baseline

Measured on 2026-12-23 with the SEO change on top of `ac4b57e`, with Node 22.22.3.

| Command | Result |
| --- | --- |
| `npm run lint` | 0 errors, 8 warnings |
| `npm test` | 192 passed, 0 failed, 2 skipped (Semgrep not installed) |
| `npm run test:vitest` | 108 passed |
| `npm audit --omit=dev --audit-level=high` | 0 vulnerabilities |
| `npm run build` | Succeeded with no `.env.local` |

## Watch out for

- To test SQL without Supabase, use `@electric-sql/pglite` in a folder outside the repository. First create the `anon`, `authenticated` and `service_role` roles, an `auth` schema (`users`, `uid()`), a `storage` schema and Supabase's default grants, and remove `create extension` lines. Then run the files in the README's order. Every file in that table ran on an empty database on 2026-12-23. All but `hmsi_donations_multi_currency_patch.sql` also ran a second time.
- Run every new or edited SQL file this way. Tests that only match SQL text with regular expressions pass on files that Postgres rejects.
- To check access rules, run `set local role anon` (or `authenticated`, with `request.jwt.claim.sub` set) inside a transaction and try the reads and writes.
- To run API routes against that schema, point `SUPABASE_URL` at a small REST and auth stand-in. For route tests without a database, use `tests/helpers/fakeSupabase.ts`.
- Some tests in `tests/*.test.mjs` search one source file for exact text. Moving code to another file breaks them even when behaviour is unchanged. Point the assertion at the new file; do not delete it.
- The main CI workflow (`.github/workflows/ci.yml`) runs only lint and build. It does not run either test suite, so run them yourself.
- A Semgrep workflow also runs on pull requests that touch `app/`, `lib/`, `components/`, `scripts/` or `tests/`. It passed all three steps locally on 2026-12-22. Run it with `semgrep==1.99.0` in a virtual environment outside the repository:
  `semgrep --config .semgrep/hmsi-sensitive-header-logging.yml app lib components scripts tests --error --no-git-ignore --metrics=off` (no findings), then
  `semgrep --test --config .semgrep/hmsi-sensitive-header-logging.yml tests/fixtures/semgrep-sensitive-header-logging.ts --metrics=off` (all pass).
- When editing those rules, add a `ruleid:` or `ok:` line to that fixture. A pattern such as `$LOGGER.$METHOD(...)` also matches any imported function, so limit the callee by name. A logger or writer with an unusual name must be added to the callee pattern. The rules match only direct shapes, so they do not replace reading what gets logged.
- `git diff --check` skips new files that are not staged, so it can pass without reading them. Stage them, then run `git diff --cached --check`. After committing, use `git diff --check origin/main...HEAD`.
- The project targets Node 24.x (`package.json`, CI, README). `CONTRIBUTING.md` still says 20.x.
- Use npm with `package-lock.json`, as CI does. A `pnpm-lock.yaml` is also committed.
- `npm ci` reported 13 vulnerabilities, including 2 critical, while the production-only audit found none. They are in development tools.
- Before opening a pull request, stage all intended files, run `git diff --cached --check`, commit on the current branch, and push that branch explicitly with `git push origin <current-branch>`. Use `gh pr list --head <current-branch> --state open` to avoid duplicates, then `gh pr create --base main --head <current-branch>`. Run `gh pr checks <number> --watch` to verify GitHub checks rather than assuming local tests cover CI.
