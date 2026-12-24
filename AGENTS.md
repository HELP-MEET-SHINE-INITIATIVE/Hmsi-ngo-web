# Instructions for AI agents

## Skills

`skills/` holds what earlier sessions learned about working on this project.

Before starting a task, read the index below and open any skill that matches.

When you learn something a later session could reuse (a working procedure, a fix that was hard to find, a trap to avoid), save it before you finish:

1. Update the matching skill, or create `skills/<short-name>/SKILL.md`.
2. Add or update its line in the index.
3. Notify the user in your reply only. End your reply with a line starting **Skill learned:** (or **Skill updated:**), followed by the skill's name and one sentence on what it covers. Do not send email notifications for skills, including via a connected Gmail account, and never write the connected account's address in this repository.

Rules for every skill:

- Record what you actually ran or checked. Mark anything else as unverified.
- **This repository is public.** Never include passwords, keys, tokens, personal data (donors, volunteers, staff, beneficiaries), anything taken from private email, Drive files or database records, or details of unfixed security problems.
- Keep it short: when to use it, the steps, and how to check they worked.
- Correct or delete advice that turns out to be wrong.

## Index

| Skill | Use it when |
| --- | --- |
| [verify-changes](skills/verify-changes/SKILL.md) | Installing, testing or building the site, opening a pull request, or checking GitHub CI |
| [check-layout](skills/check-layout/SKILL.md) | Changing the header, footer, hero, responsive styles or homepage anchor links |
| [seo-metadata](skills/seo-metadata/SKILL.md) | Adding a public page, or changing titles, share previews, noindex, the sitemap, robots or 404s |
| [public-news-categories](skills/public-news-categories/SKILL.md) | Connecting public newsroom categories and permanent companion links to a homepage feature without exposing editorial data |
| [humanitarian-briefing-data](skills/humanitarian-briefing-data/SKILL.md) | Building source-linked humanitarian maps, charts and RSS without merging separate snapshots |
| [terraform-lockfile](skills/terraform-lockfile/SKILL.md) | Terraform CI fails on `-lockfile=readonly`, or provider constraints in `infra/terraform/security-monitoring/` change |
| [portal-session-restore](skills/portal-session-restore/SKILL.md) | Portal users are sent back to `/login` after about an hour, or correct passwords are reported as invalid |
