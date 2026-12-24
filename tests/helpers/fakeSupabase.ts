import { randomUUID } from 'node:crypto';

export type Row = Record<string, any>;

/**
 * Just enough of the Supabase client to run route handlers against in-memory tables.
 * `users` maps access tokens to Supabase Auth users. Names in `broken` return errors.
 */
export function fakeSupabase(tables: Record<string, Row[]>, users: Record<string, { id: string; email: string }> = {}, broken: Set<string> = new Set()) {
  const calls = { getUser: 0 };
  const from = (name: string) => {
    const rows = (tables[name] ||= []);
    const filters: Array<(row: Row) => boolean> = [];
    let action: { insert?: Row; update?: Row; remove?: boolean } = {};
    let single = false;
    let sort: [string, boolean] | null = null;
    let limit = Infinity;
    let columns: string[] | null = null;
    const run = () => {
      if (broken.has(name)) return { data: null, error: { message: `${name} is unavailable`, code: '42P01' } };
      let found: Row[];
      if (action.insert) {
        const row: Row = { id: randomUUID(), created_at: new Date().toISOString(), ...action.insert };
        if (name === 'role_room_message_reports') {
          row.status ??= 'pending';
          if (row.reporter_auth_user_id && rows.some((other) => other.message_id === row.message_id && other.reporter_auth_user_id === row.reporter_auth_user_id)) return { data: null, error: { message: 'duplicate', code: '23505' } };
        }
        rows.push(row);
        found = [row];
      } else {
        found = rows.filter((row) => filters.every((matches) => matches(row)));
        if (action.update) found.forEach((row) => Object.assign(row, action.update));
        if (action.remove) found.forEach((row) => rows.splice(rows.indexOf(row), 1));
      }
      if (sort) {
        const [column, ascending] = sort;
        found = [...found].sort((a, b) => String(a[column]).localeCompare(String(b[column])) * (ascending ? 1 : -1));
      }
      const data = found.slice(0, limit).map((row) => (columns ? Object.fromEntries(Object.entries(row).filter(([key]) => columns!.includes(key))) : { ...row }));
      return { data: single ? data[0] || null : data, error: null };
    };
    const query: any = {
      // Returns only the named columns, like the real client. '*' and joined tables return everything.
      select: (names?: string) => ((columns = names && !/[*(]/.test(names) ? names.split(',').map((name) => name.trim()) : null), query),
      insert: (row: Row) => ((action = { insert: row }), query),
      update: (row: Row) => ((action = { update: row }), query),
      delete: () => ((action = { remove: true }), query),
      eq: (column: string, value: unknown) => (filters.push((row) => row[column] === value), query),
      in: (column: string, values: unknown[]) => (filters.push((row) => values.includes(row[column])), query),
      neq: (column: string, value: unknown) => (filters.push((row) => row[column] != null && row[column] !== value), query),
      gte: (column: string, value: string) => (filters.push((row) => row[column] >= value), query),
      // Supports .not(column, 'is', null), used to find pinned rows.
      not: (column: string, operator: string, value: unknown) => (filters.push((row) => !(operator === 'is' && value === null) || row[column] != null), query),
      ilike: (column: string, pattern: string) => {
        const regex = new RegExp(`^${pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.')}$`, 'i');
        return (filters.push((row) => regex.test(row[column])), query);
      },
      or: (expression: string) => {
        const conditions = expression.split(',').map((part) => part.split('.'));
        filters.push((row) => conditions.some(([column, operator, ...value]) => {
          if (operator === 'eq') return row[column] === value.join('.');
          if (operator === 'ilike') return typeof row[column] === 'string' && row[column].toLowerCase() === value.join('.').toLowerCase();
          throw new Error(`Unsupported fake Supabase OR operator: ${operator}`);
        }));
        return query;
      },
      order: (column: string, options?: { ascending?: boolean }) => ((sort = [column, options?.ascending !== false]), query),
      limit: (count: number) => ((limit = count), query),
      single: () => ((single = true), query),
      maybeSingle: () => ((single = true), query),
      then: (resolve: (value: unknown) => unknown, reject?: (cause: unknown) => unknown) => Promise.resolve(run()).then(resolve, reject),
    };
    return query;
  };
  const auth = { getUser: async (token: string) => { calls.getUser += 1; return { data: { user: users[token] || null }, error: users[token] ? null : { status: 401 } }; } };
  return { client: { from, auth } as any, tables, users, broken, calls };
}

/** The portal session cookie for an access token, in the format lib/portalAuth.ts writes. */
export function portalCookie(accessToken: string) {
  const value = Buffer.from(JSON.stringify({ accessToken, refreshToken: 'refresh', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
  return `hmsi_portal_session=${value}`;
}

/** An unsigned access token with a real expiry, since only the fake Auth server checks it. */
export function accessToken(name: string, secondsLeft = 3600) {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${part({ alg: 'none' })}.${part({ sub: name, exp: Math.floor(Date.now() / 1000) + secondsLeft })}.${name}`;
}
