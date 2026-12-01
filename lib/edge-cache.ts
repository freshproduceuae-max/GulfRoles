/** Cloudflare's cache is local to the colo and is not a subrequest. Node tests have no cache. */

interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

function cacheStore(): EdgeCache | null {
  try {
    const cachesGlobal = (globalThis as { caches?: { default?: EdgeCache } }).caches;
    return cachesGlobal?.default ?? null;
  } catch {
    return null;
  }
}

export async function readEdgeCache(key: string): Promise<string | null> {
  const cache = cacheStore();
  if (!cache) return null;
  try {
    const hit = await cache.match(new Request(key));
    if (!hit) return null;
    return await hit.text();
  } catch {
    return null;
  }
}

export async function writeEdgeCache(key: string, body: string, seconds: number): Promise<void> {
  const cache = cacheStore();
  if (!cache) return;
  try {
    await cache.put(
      new Request(key),
      new Response(body, {
        headers: {
          'Cache-Control': `public, s-maxage=${seconds}`,
          'Content-Type': 'text/plain; charset=utf-8',
        },
      })
    );
  } catch {
    // A cache write must not fail the page.
  }
}
