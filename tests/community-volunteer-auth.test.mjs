import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const viewer = read('lib/newsletterAccess.ts');

test('volunteer identity is verified from the portal session, not request-supplied email and role', () => {
  assert.match(viewer, /const identity = await getPortalIdentity\(request\)/);
  assert.match(viewer, /identity\.role !== 'volunteer' \|\| identity\.email !== email/);
  assert.match(viewer, /return \{ email: identity\.email, name: identity\.name, role: 'volunteer' \}/);
  assert.doesNotMatch(viewer, /from\('volunteer_applications'\)/);
});

test('community reads, posts, comments, likes, and comment reports share the verified viewer helper', () => {
  for (const route of [
    'app/api/community/route.ts',
    'app/api/community/comments/route.ts',
    'app/api/community/likes/route.ts',
    'app/api/admin/moderation/route.ts',
  ]) {
    assert.match(read(route), /getNewsletterViewer\(/, `${route} must use the shared authenticated viewer`);
  }
});
