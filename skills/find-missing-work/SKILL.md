---
name: find-missing-work
description: Find a file or change from an earlier session that is not in the current checkout, including commits pushed to a branch after its pull request was merged.
---

# Find missing work

## When to use

Someone names a file or change that should exist but is not in the checkout.

- Untracked files do not carry over to a new session's checkout.
- The Arena checkout is a shallow clone, so its `git log` cannot show other branches or older commits.
- A commit pushed to a branch after its pull request merged never reaches `main`,
  although the pull request still shows as merged.

## Steps

Search a full copy outside the repository, so the working checkout is not changed:

```bash
gh repo clone HELP-MEET-SHINE-INITIATIVE/Hmsi-ngo-web /tmp/full -- --bare -q
cd /tmp/full
git fetch -q origin '+refs/pull/*:refs/pull/*'
git log --all --format='%h %ad %s' --date=iso -- '*<file name>*'
git for-each-ref --contains <commit> --format='%(refname)'
git merge-base --is-ancestor <commit> main && echo "on main" || echo "not on main"
```

Restore only what was asked for, from the repository root:

```bash
git -C /tmp/full show <commit>:<path> > <path>
```

Do not rewrite a missing file from memory. If no ref has it, say so and ask for a copy.

## Check

`git -C /tmp/full rev-parse <commit>:<path>` and `git hash-object <path>` print the same hash.

Used on 2026-12-23 to restore `supabase/opportunity_review_audit_patch.sql` from a commit
pushed after pull request #34 merged.
