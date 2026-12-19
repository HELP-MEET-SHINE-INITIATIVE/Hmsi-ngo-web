# Private help request and campaign bridge: pre-launch checklist

Use this checklist in a **staging HMSI environment only** before enabling real submissions. Do not use real beneficiary details or photos in tests.

## Environment and access

- [ ] Confirm the staging app points to the correct HMSI staging Supabase project.
- [ ] Confirm the service-role key is server-only and is not exposed in client bundles or browser requests.
- [ ] Confirm `hmsi-private-help-evidence` is private and accepts only the intended image MIME types and size limit.
- [ ] Confirm `fundraiser-images` is public only for approved campaign assets.
- [ ] Confirm `/admin/help-requests` redirects unauthenticated visitors and its API routes return 401 without the admin session.
- [ ] Confirm the Admin Control Center has a working link to the restricted queue.

## Synthetic end-to-end review

Use a synthetic name, mailbox, summary, and generated test images that contain no personal information.

1. [ ] Submit a private request with one required verification image and no public photo. Confirm it appears only in the admin queue and does not create a fundraiser.
2. [ ] Submit a second synthetic request with a distinct public-safe candidate image and explicit consent. Confirm both images are stored in the private bucket and only admins can open short-lived signed review links.
3. [ ] Confirm the candidate is not publicly retrievable before review. Reject one test candidate and verify it cannot be used to create a campaign draft.
4. [ ] Approve the other candidate. Confirm this approval alone does not create or publish a fundraiser.
5. [ ] Create a draft with intentionally public-safe copy. Confirm the fundraiser is `pending`, does not appear in public fundraiser/impact listings, and its image remains private.
6. [ ] Attempt to activate the linked draft through the standard fundraiser editor/API. Confirm it is denied.
7. [ ] Use the explicit campaign publication action. Confirm the fundraiser becomes active and only then is the campaign image copied to public storage.
8. [ ] Confirm public pages show the campaign copy/photo only after publication. Confirm the private summary, contact details, and verification image are absent from public API responses and pages.
9. [ ] Confirm the private queue records the draft creator and publication approver and that a repeated publication request cannot create duplicate active assets.
10. [ ] Delete all synthetic requests, pending/active test campaigns, and test images from staging after capturing non-sensitive test results.

## Operational approvals required before real intake

- [ ] HMSI confirms the named triage owner and access scope.
- [ ] HMSI approves safeguarding, escalation, urgent-risk and referral procedures and tells reviewers how to handle unsafe contact preferences.
- [ ] HMSI approves a retention and secure-deletion schedule for requests and both image types.
- [ ] HMSI defines a safe alternative for people who cannot or should not provide a photo; do not ask them to send sensitive evidence through ordinary email.
- [ ] HMSI/privacy counsel approves the privacy notice and confirms the lawful basis and notice language for private evidence and optional public-photo consent.
- [ ] Reviewers are trained not to copy case summaries or private proof images into campaign copy.

## Release gate

- [ ] `npm test`, `npx tsc --noEmit`, `npm run build`, and `git diff --check` pass.
- [ ] Review all intended branch changes, including unrelated files changed in the branch, before push.
- [ ] Do not enable real intake until staging tests and operational approvals above are complete.
