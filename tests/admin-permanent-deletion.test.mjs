import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

const root = new URL('..', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

const routeCases = [
  ['fundraiser', 'app/api/admin/fundraisers/[id]/route.ts', ['getAdminEmailFromCookie', 'hasSameOrigin', 'isUuid', "from('donations')", "status: 409", 'publisher-images/', 'permanently delete']],
  ['news', 'app/api/news/route.ts', ['getNewsletterViewer', 'hasSameOrigin', 'isUuid', '.delete()', 'News article not found']],
  ['story', 'app/api/stories/route.ts', ['getNewsletterViewer', 'hasSameOrigin', 'isUuid', 'outreach-gallery/', '.delete()']],
  ['newsletter', 'app/api/newsletter/route.ts', ['getNewsletterViewer', 'hasSameOrigin', 'isUuid', 'publisher-images/', 'Sent newsletters']],
  ['sponsorship', 'app/api/admin/sponsorships/route.ts', ['getAdminEmailFromCookie', 'hasSameOrigin', 'isUuid', '.delete()', 'payment']],
  ['moderation', 'app/api/admin/moderation/route.ts', ['getAdminEmailFromCookie', 'hasSameOrigin', 'isUuid', '.delete()']],
  ['inbox', 'app/api/admin/inbox/threads/route.ts', ['getAdminEmailFromCookie', 'hasSameOrigin', 'isUuid', '.delete()']],
];

test('permanent-delete API routes retain server authorization and input guards', async () => {
  for (const [name, path, tokens] of routeCases) {
    const source = await read(path);
    for (const token of tokens) assert.ok(source.includes(token), `${name} route must retain ${token}`);
  }
});

test('permanent-delete UI keeps confirmation and immediate local removal safeguards', async () => {
  const uiCases = [
    ['fundraiser', 'components/FundraiserAdminManager.tsx', ['window.confirm', 'method: \'DELETE\'', 'setVisibleFundraisers((current) => current.filter']],
    ['newsroom', 'components/NewsroomStudio.tsx', ['window.confirm', "method: action === 'delete' ? 'DELETE' : 'PATCH'", 'setArticles((current) => current.filter']],
    ['stories', 'components/FeaturedStoryStudio.tsx', ['window.confirm', 'method: \'DELETE\'', 'setStories((current) => current.filter']],
    ['newsletter', 'components/NewsletterStudio.tsx', ['setDeleteDraftId', "method: action === 'delete' ? 'DELETE' : 'POST'", 'setDrafts((current) => current.filter', 'Confirm delete']],
    ['inbox', 'components/CommunicationsWorkspace.tsx', ['window.confirm', 'method: \'DELETE\'', 'setThreads((current) => current.filter']],
  ];
  for (const [name, path, tokens] of uiCases) {
    const source = await read(path);
    for (const token of tokens) assert.ok(source.includes(token), `${name} UI must retain ${token}`);
  }
});

test('fundraiser deletion does not expose internal failure details', async () => {
  const source = await read('app/api/admin/fundraisers/[id]/route.ts');
  assert.ok(source.includes("return NextResponse.json({ error: 'We could not permanently delete this fundraiser right now. Please try again.' }, { status: 500 })"));
  assert.ok(!source.includes('We could not delete this fundraiser: ${message}'));
});
