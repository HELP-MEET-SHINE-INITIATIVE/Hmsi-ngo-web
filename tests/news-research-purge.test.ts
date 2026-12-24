import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = { id: string; status: string; ai: boolean; created_at: string };
let rows: Row[] = [];
let auditCalls: Array<Record<string, unknown>> = [];
let adminActor: string | null = 'admin@example.org';
let sameOrigin = true;

vi.mock('../lib/supabaseAdmin', () => ({ getSupabaseAdmin: () => fakeAdmin }));
vi.mock('../lib/editorialAdmin', () => ({
  getEditorialAdmin: () => adminActor,
  hasSameOrigin: () => sameOrigin,
}));
vi.mock('../lib/hmsiAssistant', () => ({
  recordAssistantAudit: vi.fn(async (input: Record<string, unknown>) => { auditCalls.push(input); }),
}));

// Minimal chainable fake: applies only the status filter and the batch limit, which are what the purge relies on.
function builder(state: { statuses?: string[]; limit?: number; mode: 'select' | 'count' | 'delete'; ids?: string[] }) {
  const api = {
    or: () => api,
    in: (column: string, values: string[]) => { if (column === 'status') state.statuses = values; if (column === 'id') state.ids = values; return api; },
    lt: () => api,
    order: () => api,
    limit: (n: number) => { state.limit = n; return api; },
    select: (_cols: string, opts?: { count?: string; head?: boolean }) => { if (state.mode !== 'delete') state.mode = opts?.head ? 'count' : 'select'; return api; },
    delete: () => { state.mode = 'delete'; return api; },
    then: (resolve: (value: unknown) => void) => {
      const matches = rows.filter((row) => row.ai && (!state.statuses || state.statuses.includes(row.status)) && (!state.ids || state.ids.includes(row.id)));
      if (state.mode === 'count') return resolve({ count: matches.length, error: null });
      if (state.mode === 'delete') {
        const removed = matches.map((row) => row.id);
        rows = rows.filter((row) => !removed.includes(row.id));
        return resolve({ data: removed.map((id) => ({ id })), error: null });
      }
      return resolve({ data: matches.slice(0, state.limit ?? matches.length).map((row) => ({ id: row.id })), error: null });
    },
  };
  return api;
}

const fakeAdmin = { from: () => builder({ mode: 'select' }) };

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request('https://example.org/api/admin/news/research-purge', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

async function call(body: unknown) {
  const { POST } = await import('../app/api/admin/news/research-purge/route');
  const response = await POST(post(body));
  return { status: response.status, json: await response.json() };
}

describe('AI-generated news purge', () => {
  beforeEach(() => {
    rows = [
      { id: 'a', status: 'draft', ai: true, created_at: '2026-01-01T00:00:00Z' },
      { id: 'b', status: 'archived', ai: true, created_at: '2026-01-02T00:00:00Z' },
      { id: 'c', status: 'published', ai: true, created_at: '2026-01-03T00:00:00Z' },
      { id: 'd', status: 'draft', ai: false, created_at: '2026-01-04T00:00:00Z' },
    ];
    auditCalls = [];
    adminActor = 'admin@example.org';
    sameOrigin = true;
  });

  it('dry run counts matching non-published AI rows and deletes nothing', async () => {
    const result = await call({ dryRun: true });
    expect(result.status).toBe(200);
    expect(result.json).toMatchObject({ dryRun: true, matched: 2 });
    expect(rows).toHaveLength(4);
    expect(auditCalls).toHaveLength(0);
  });

  it('refuses permanent deletion without the exact confirmation phrase', async () => {
    const result = await call({ dryRun: false, confirm: 'yes' });
    expect(result.status).toBe(400);
    expect(rows).toHaveLength(4);
  });

  it('deletes only matching AI rows, keeps published and human rows, and audits counts', async () => {
    const result = await call({ dryRun: false, confirm: 'DELETE_AI_GENERATED_NEWS' });
    expect(result.status).toBe(200);
    expect(result.json).toMatchObject({ dryRun: false, deleted: 2 });
    expect(rows.map((row) => row.id).sort()).toEqual(['c', 'd']);
    expect(auditCalls).toEqual([expect.objectContaining({ action: 'news_ai_generated_purged', details: expect.objectContaining({ deleted: 2, includePublished: false }) })]);
  });

  it('includes published AI rows only when explicitly requested', async () => {
    const result = await call({ dryRun: false, confirm: 'DELETE_AI_GENERATED_NEWS', includePublished: true });
    expect(result.json).toMatchObject({ deleted: 3 });
    expect(rows.map((row) => row.id)).toEqual(['d']);
  });

  it('rejects anonymous and cross-site requests', async () => {
    adminActor = null;
    expect((await call({ dryRun: true })).status).toBe(401);
    adminActor = 'admin@example.org';
    sameOrigin = false;
    expect((await call({ dryRun: true })).status).toBe(403);
    expect(rows).toHaveLength(4);
  });
});
