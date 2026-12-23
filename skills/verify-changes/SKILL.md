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

Measured on 2026-12-23 with the task notice change on top of `f61e65e`, with Node 22.22.3 and npm 10.9.8.

| Command | Result |
| --- | --- |
| `npm run lint` | 0 errors, 9 warnings |
| `npm test` | 192 passed, 0 failed, 2 skipped (Semgrep not installed) |
| `npm run test:vitest` | 45 passed |
| `npm audit --omit=dev --audit-level=high` | 0 vulnerabilities |
| `npm run build` | Succeeded with no `.env.local` |

## Watch out for

- To run API routes against the repository's schema without Supabase, load `supabase/*.sql` (not the dry-run files) into `@electric-sql/pglite` one statement at a time, retrying until nothing more succeeds, and point `SUPABASE_URL` at a small REST and auth stand-in. Loading whole files fails on dependencies between them.
- The main CI workflow (`.github/workflows/ci.yml`) runs only lint and build. It does not run either test suite, so run them yourself.
- A Semgrep workflow also runs on pull requests that touch `app/`, `lib/`, `components/`, `scripts/` or `tests/`. It passed all three steps locally on 2026-12-22. Run it with `semgrep==1.99.0` in a virtual environment outside the repository:
  `semgrep --config .semgrep/hmsi-sensitive-header-logging.yml app lib components scripts tests --error --no-git-ignore --metrics=off` (no findings), then
  `semgrep --test --config .semgrep/hmsi-sensitive-header-logging.yml tests/fixtures/semgrep-sensitive-header-logging.ts --metrics=off` (all pass).
- When editing those rules, add a `ruleid:` or `ok:` line to that fixture. A pattern such as `$LOGGER.$METHOD(...)` also matches any imported function, so limit the callee by name. A logger or writer with an unusual name must be added to the callee pattern. The rules match only direct shapes, so they do not replace reading what gets logged.
- `git diff --check` skips new files that are not staged, so it can pass without reading them. Stage them, then run `git diff --cached --check`. After committing, use `git diff --check origin/main...HEAD`.
- The project targets Node 24.x (`package.json`, CI, README). `CONTRIBUTING.md` still says 20.x.
- Use npm with `package-lock.json`, as CI does. A `pnpm-lock.yaml` is also committed.
- `npm ci` reported 13 vulnerabilities, including 2 critical, while the production-only audit found none. They are in development tools.
