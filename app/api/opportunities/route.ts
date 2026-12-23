import { NextResponse } from 'next/server';
import { getOpenOpportunities } from '../../../lib/publicContent';

export const runtime = 'nodejs';

export async function GET() {
  try {
    return NextResponse.json({ opportunities: await getOpenOpportunities() });
  } catch (error) {
    console.error('[Opportunities] Failed to load opportunities:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Opportunities are temporarily unavailable.' }, { status: 503 });
  }
}
