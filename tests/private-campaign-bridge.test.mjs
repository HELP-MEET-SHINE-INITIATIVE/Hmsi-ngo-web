import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const route = await readFile(new URL('../app/api/admin/help-requests/campaigns/route.ts', import.meta.url), 'utf8');
const fundraiserRoute = await readFile(new URL('../app/api/admin/fundraisers/[id]/route.ts', import.meta.url), 'utf8');
const migration = await readFile(new URL('../supabase/private_help_requests_patch.sql', import.meta.url), 'utf8');
const queue = await readFile(new URL('../components/PrivateHelpRequestQueue.tsx', import.meta.url), 'utf8');

test('campaign bridge requires previously consented and reviewed public candidate photo', () => {
  assert.match(route, /public_photo_consent/);
  assert.match(route, /public_media_status !== 'approved_for_campaign'/);
  assert.match(route, /status: 'pending'/);
  assert.match(route, /campaign-drafts\//);
});

test('current configured administrator can perform a separate publication approval, and draft image is private until publication', () => {
  assert.doesNotMatch(route, /campaign_draft_created_by === email/);
  assert.match(route, /status: 'active'.*image_url/s);
  assert.match(route, /campaign_published_by: email/);
  assert.match(fundraiserRoute, /requires a separate publication approval in the private help-request review queue/);
});

test('bridge schema links campaigns and records draft and publication reviewers', () => {
  assert.match(migration, /linked_fundraiser_id text unique references public\.fundraisers\(id\)/);
  assert.match(migration, /campaign_draft_created_by text/);
  assert.match(migration, /campaign_published_by text/);
  assert.match(queue, /Never copy private case details or evidence/);
});
