/**
 * Full-page cache at the Worker edge (Cloudflare Cache API, free plan).
 * A HIT is served straight from caches.default, so Next.js SSR and Neon are skipped.
 * Only anonymous GET requests for public listing pages are cached.
 */

export interface EdgeCacheLike {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

interface Ctx {
  waitUntil(promise: Promise<unknown>): void;
}

type NextFetch = (request: Request, env: unknown, ctx: Ctx) => Promise<Response>;

const REGION_PATHS = new Set(['/ae', '/sa', '/in', '/au', '/us']);
const SHORT_TTL_PATHS = new Set(['/', '/search']);
const HUB_PATH = /^\/jobs\/[a-z]+(?:-[a-z]+)*(?:\/[a-z]+(?:-[a-z]+)*)?\/?$/;
const JOB_PATH = /^\/jobs\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/i;
const BYPASS_PREFIXES = ['/api/', '/admin', '/employer', '/auth', '/contact', '/login', '/dashboard', '/post-job', '/_next/'];
const SESSION_COOKIE = /(^|;\s*)(__Secure-|__Host-)?(next-auth|authjs)[^=]*=|session/i;

/** Seconds a page may be served from the edge cache, or null when the path is not cacheable. */
export function cacheTtlFor(pathname: string): number | null {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
  if (BYPASS_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return null;
  if (path === '/sitemap.xml' || JOB_PATH.test(pathname) || HUB_PATH.test(path)) return 1800;
  if (SHORT_TTL_PATHS.has(path) || REGION_PATHS.has(path) || path === '/robots.txt') return 300;
  return null;
}

export function isCacheableRequest(request: Request): boolean {
  if (request.method !== 'GET') return false;
  const url = new URL(request.url);
  if (cacheTtlFor(url.pathname) === null) return false;
  // React Server Component payloads are a different body for the same URL.
  if (request.headers.has('rsc') || request.headers.has('next-router-state-tree') || url.searchParams.has('_rsc')) return false;
  if (request.headers.has('authorization')) return false;
  const cookie = request.headers.get('cookie') || '';
  if (cookie && SESSION_COOKIE.test(cookie)) return false;
  return true;
}

function cacheKey(request: Request): Request {
  const url = new URL(request.url);
  url.searchParams.delete('_rsc');
  return new Request(url.toString(), { method: 'GET' });
}

function defaultCache(): EdgeCacheLike | null {
  try {
    return (globalThis as { caches?: { default?: EdgeCacheLike } }).caches?.default ?? null;
  } catch {
    return null;
  }
}

function withHeader(response: Response, value: 'HIT' | 'MISS'): Response {
  const copy = new Response(response.body, response);
  copy.headers.set('x-jb-cache', value);
  return copy;
}

export async function withPageCache(
  request: Request,
  env: unknown,
  ctx: Ctx,
  next: NextFetch,
  cache: EdgeCacheLike | null = defaultCache()
): Promise<Response> {
  if (!cache || !isCacheableRequest(request)) return next(request, env, ctx);

  const key = cacheKey(request);
  try {
    const hit = await cache.match(key);
    if (hit) return withHeader(hit, 'HIT');
  } catch {
    // Cache read failure falls through to the app.
  }

  const response = await next(request, env, ctx);
  const ttl = cacheTtlFor(new URL(request.url).pathname) ?? 300;
  if (response.status === 200 && !response.headers.has('set-cookie')) {
    const stored = new Response(response.clone().body, response);
    stored.headers.set('Cache-Control', `public, s-maxage=${ttl}`);
    stored.headers.delete('x-jb-cache');
    try {
      ctx.waitUntil(cache.put(key, stored).catch(() => undefined));
    } catch {
      // A failed cache write must not fail the page.
    }
  }
  return withHeader(response, 'MISS');
}
