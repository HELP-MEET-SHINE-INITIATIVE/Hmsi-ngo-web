import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const intake = read('app/get-help/PrivateHelpRequestForm.tsx');
const page = read('app/get-help/page.tsx');
const submitApi = read('app/api/help-requests/route.ts');
const adminApi = read('app/api/admin/help-requests/route.ts');
const adminPage = read('app/admin/help-requests/page.tsx');
const schema = read('supabase/private_help_requests_patch.sql');

test('get-help uses a private intake rather than the public fundraiser submission form', () => {
  assert.match(page, /PrivateHelpRequestForm/);
  assert.doesNotMatch(page, /CreateFundraiserContent/);
  assert.match(intake, /does not publish a fundraiser/i);
  assert.match(intake, /Private evidence photo \(required\)/);
  assert.match(intake, /Separate public-safe photo \(optional\)/);
  assert.match(intake, /public_photo_consent/);
  assert.match(intake, /privacy_consent/);
  assert.match(intake, /safe_to_leave_message/);
  assert.match(intake, /never shown to donors automatically/i);
});

test('public help intake validates same-origin, honeypot, consent, rate limits, and private photo storage', () => {
  assert.match(submitApi, /hasSameOrigin\(request\)/);
  assert.match(submitApi, /form\.get\('privacy_consent'\) === 'true'/);
  assert.match(submitApi, /form\.get\('website'\)/);
  assert.match(submitApi, /gte\('created_at', since\)/);
  assert.match(submitApi, /recent\.count \|\| 0\) >= 3/);
  assert.match(submitApi, /form\.get\('proof_photo'\), true/);
  assert.match(submitApi, /form\.get\('public_photo'\)/);
  assert.match(submitApi, /publicPhotoConsent/);
  assert.match(submitApi, /hmsi-private-help-evidence/);
  assert.match(submitApi, /optimizeUploadedImage/);
  assert.match(submitApi, /private_help_requests/);
  assert.doesNotMatch(submitApi, /getPublicUrl/);
  assert.doesNotMatch(submitApi, /createFundraiser/);
});

test('private help data has no browser table grants and only approved triage states', () => {
  assert.match(schema, /alter table public\.private_help_requests enable row level security/);
  assert.match(schema, /revoke all on table public\.private_help_requests from anon, authenticated/);
  assert.match(schema, /to service_role using \(true\) with check \(true\)/);
  assert.match(schema, /'submitted', 'reviewing', 'referred', 'resolved', 'closed'/);
  assert.match(schema, /retention schedule before production use/i);
  assert.match(schema, /triage_owner text not null default 'Godspower Folorunsho Adebusoye'/);
  assert.match(schema, /proof_image_path text not null/);
  assert.match(schema, /public_photo_consent boolean not null default false/);
  assert.match(schema, /'hmsi-private-help-evidence',[\s\S]+false/);
});

test('triage API and page require administrator authentication and constrain status transitions', () => {
  assert.match(adminApi, /getAdminEmailFromCookie/);
  assert.match(adminApi, /hasSameOrigin\(request\)/);
  assert.match(adminApi, /TRANSITIONS/);
  assert.match(adminApi, /createSignedUrl\(item\.proof_image_path, 5 \* 60\)/);
  assert.match(adminApi, /createSignedUrl\(item\.public_image_path, 5 \* 60\)/);
  assert.match(adminApi, /public_photo_review/);
  assert.match(adminApi, /eq\('triage_status', current\.data\.triage_status\)/);
  assert.match(adminPage, /getAdminEmailFromCookie/);
  assert.match(adminPage, /robots: \{ index: false, follow: false \}/);
});
