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

Measured on 2026-12-22 at commit `2596608`, with Node 22.22.3 and npm 10.9.8.

| Command | Result |
| --- | --- |
| `npm run lint` | 0 errors, 9 warnings |
| `npm test` | 192 passed, 0 failed, 2 skipped (Semgrep not installed) |
| `npm run test:vitest` | 28 passed |
| `npm audit --omit=dev --audit-level=high` | 0 vulnerabilities |
| `npm run build` | Succeeded with no `.env.local` |

## Watch out for

- The main CI workflow (`.github/workflows/ci.yml`) runs only lint and build. It does not run either test suite, so run them yourself.
- A Semgrep workflow also runs on pull requests that touch `app/`, `lib/`, `components/`, `scripts/` or `tests/`. It fails on `main` too (checked 2026-12-22 at `2596608`), so compare with `main` before assuming your change caused it. To compare, install `semgrep==1.99.0` in a virtual environment outside the repository and run this on both:
  `semgrep --config .semgrep/hmsi-sensitive-header-logging.yml app lib components scripts tests --error --no-git-ignore --metrics=off`
- `git diff --check` skips new files that are not staged, so it can pass without reading them. Stage them, then run `git diff --cached --check`. After committing, use `git diff --check origin/main...HEAD`.
- The project targets Node 24.x (`package.json`, CI, README). `CONTRIBUTING.md` still says 20.x.
- Use npm with `package-lock.json`, as CI does. A `pnpm-lock.yaml` is also committed.
- `npm ci` reported 13 vulnerabilities, including 2 critical, while the production-only audit found none. They are in development tools.
