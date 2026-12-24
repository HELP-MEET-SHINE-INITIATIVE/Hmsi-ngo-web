import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Worker assistance runs in the Supabase Edge Function `worker-assistant`.
// The Gemini key and the audit writes live in Supabase; this route only forwards the
// request and the worker's session cookie. The browser never talks to Supabase or Gemini directly.
const FUNCTION_SLUG = 'worker-assistant';
const FUNCTION_TIMEOUT_MS = 45_000;

function error(message: string, status = 400) { return NextResponse.json({ error: message }, { status }); }

function getFunctionUrl() {
  const base = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  return base ? `${base}/functions/v1/${FUNCTION_SLUG}` : null;
}

export async function POST(request: Request) {
  const url = getFunctionUrl();
  if (!url) return error('Worker assistance is temporarily unavailable.', 503);

  const cookie = request.headers.get('cookie');
  if (!cookie) return error('Complete HMSI onboarding before using worker assistance.', 401);

  const body = await request.text();
  let upstream: Response;
  try {
    upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie },
      body,
      cache: 'no-store',
      signal: AbortSignal.timeout(FUNCTION_TIMEOUT_MS),
    });
  } catch {
    return error('Worker assistance is temporarily unavailable.', 503);
  }

  const payload = await upstream.json().catch(() => null);
  if (!payload || typeof payload !== 'object') return error('Worker assistance is temporarily unavailable.', 502);
  return NextResponse.json(payload, { status: upstream.status });
}
