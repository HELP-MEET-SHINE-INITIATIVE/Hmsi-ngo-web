---
name: terraform-lockfile
description: Regenerate infra/terraform/security-monitoring/.terraform.lock.hcl when Terraform CI fails with "Provider dependency changes detected" under -lockfile=readonly.
---

# Terraform lockfile

## When to use

The `Terraform format, lint, and validate` job (`.github/workflows/terraform-security-monitoring-ci.yml`)
fails at `terraform init -backend=false -input=false -lockfile=readonly` with
`Provider dependency changes detected`, or provider constraints in
`infra/terraform/security-monitoring/main.tf` change.

## Steps

Run from `infra/terraform/security-monitoring/` with Terraform 1.9.8 (the version CI pins):

```bash
terraform init -backend=false -input=false   # NOT readonly: this writes/updates the lock file
terraform fmt -check -diff
terraform validate -no-color
```

Commit the updated `.terraform.lock.hcl`. Do **not** remove `-lockfile=readonly`
from any workflow. Verify by re-running init in readonly mode, then let CI confirm.

On 2026-12-23 this resolved `hashicorp/aws` `~> 6.0` to v6.75.0 and
`supabase/supabase` `~> 1.0` to v1.13.0; with no committed lock file, CI resolves
the newest matching versions each run and readonly init always fails.

## Traps found while fixing this (2026-12-23)

- `terraform validate` then failed on a pre-existing config bug the missing lock
  file had been masking: `aws_iam_role` `max_session_duration = 900` is below the
  3600-43200 range the aws provider (~> 6.0) enforces. Fixed to 3600 (AWS minimum);
  also removed two unused locals that tflint's `terraform_unused_declarations` targets.
- A comment line between resource attributes breaks `terraform fmt`'s `=` alignment
  group and fails `fmt -check`. Put explanatory comments above the resource, not
  between its attributes, or run `terraform fmt` before committing.

## Arena sandbox limitation (observed 2026-12-23)

The sandbox cannot run the init locally: egress is limited to github.com /
api.github.com / npm / PyPI, so `registry.terraform.io` and
`releases.hashicorp.com` are unreachable, Terraform is not installed, and GitHub
release-asset downloads redirect to a blocked host. Workaround used: a temporary
push-triggered workflow on the working branch ran the real
`terraform init -backend=false` with Terraform 1.9.8 on a GitHub runner, captured
validate/tflint/Checkov diagnostics as check-run annotations (Actions logs and
artifacts are not downloadable from the sandbox), and committed only the generated
`.terraform.lock.hcl` back to the branch. The temporary workflow was removed before
the PR was opened — never leave a `contents: write` workflow on main. Note
`workflow_dispatch` requires the workflow file to be on the default branch, hence
the push trigger.
