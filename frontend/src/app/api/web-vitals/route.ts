import { z } from 'zod';
import { indexablePaths } from '@/lib/seo';
import { readBoundedUploadRequest, UploadRequestTooLargeError } from '@/lib/server/upload-request';

export const runtime = 'nodejs';

const areas = new Set([
  'home',
  ...indexablePaths.filter(Boolean).map((path) => path.slice(1)),
  'login', 'register', 'join', 'intake', 'account', 'organizations', 'messages',
  'notifications', 'support', 'billing', 'transactions', 'providers', 'provider-deals',
  'discover', 'projects', 'clarifications', 'recommendations', 'negotiations',
  'agreements', 'provider', 'provider-start', 'opportunities', 'proposals', 'ops',
  'platform', 'blinkera-ceo', 'admin', 'disputes', 'finance'
]);

const schema = z.object({
  name: z.enum(['LCP', 'INP', 'CLS', 'FCP', 'TTFB']),
  value: z.number().finite().min(0).max(600_000),
  rating: z.enum(['good', 'needs-improvement', 'poor']),
  locale: z.enum(['en', 'ar']),
  area: z.string().max(80),
  device: z.enum(['mobile', 'desktop'])
}).strict();

let windowStarted = Date.now();
let received = 0;

export async function POST(request: Request) {
  if (process.env.BLINKERA_WEB_VITALS !== '1') {
    return new Response(null, { status: 404 });
  }
  const now = Date.now();
  if (now - windowStarted >= 60_000) {
    windowStarted = now;
    received = 0;
  }
  received += 1;
  if (received > 600) return new Response(null, { status: 429 });

  try {
    const bounded = await readBoundedUploadRequest(request, 2048);
    let input: unknown;
    try {
      input = await bounded.json();
    } catch {
      return new Response(null, { status: 400 });
    }
    const parsed = schema.safeParse(input);
    if (!parsed.success) return new Response(null, { status: 400 });
    console.info(JSON.stringify({
      level: 'info',
      event: 'web_vitals',
      ...parsed.data,
      area: areas.has(parsed.data.area) ? parsed.data.area : 'other'
    }));
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof UploadRequestTooLargeError) return new Response(null, { status: 413 });
    throw error;
  }
}
