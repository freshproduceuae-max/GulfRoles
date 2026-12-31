import assert from 'node:assert/strict';
import test from 'node:test';
import { cacheTtlFor, isCacheableRequest, withPageCache, type EdgeCacheLike } from '../lib/worker-page-cache';

function memoryCache(): EdgeCacheLike & { store: Map<string, Response> } {
  const store = new Map<string, Response>();
  return {
    store,
    async match(request) {
      const hit = store.get(request.url);
      return hit ? hit.clone() : undefined;
    },
    async put(request, response) {
      store.set(request.url, response);
    },
  };
}

const ctx = { pending: [] as Promise<unknown>[], waitUntil(p: Promise<unknown>) { this.pending.push(p); } };

test('public listing, static info, and read-only public API paths are cacheable', () => {
  assert.equal(cacheTtlFor('/'), 900);
  assert.equal(cacheTtlFor('/search'), 900);
  assert.equal(cacheTtlFor('/ae'), 900);
  assert.equal(cacheTtlFor('/jobs/fd12102e-bce3-4000-837b-205cea6e363d'), 3600);
  assert.equal(cacheTtlFor('/sitemap.xml'), 3600);
  assert.equal(cacheTtlFor('/robots.txt'), 3600);
  for (const path of ['/about', '/privacy', '/terms', '/contact', '/faq', '/help', '/cookies', '/salary-guide', '/blog', '/careers']) {
    assert.equal(cacheTtlFor(path), 3600, path);
  }
  assert.equal(cacheTtlFor('/api/jobs'), 300);
  assert.equal(cacheTtlFor('/api/health'), 300);
  assert.equal(cacheTtlFor('/api/jobs/fd12102e-bce3-4000-837b-205cea6e363d'), 900);
  for (const path of ['/admin', '/employer/login', '/_next/static/a.js', '/profile', '/api/profile', '/api/employer/jobs', '/api/admin/api-keys', '/api/cron/daily', '/api/contact']) {
    assert.equal(cacheTtlFor(path), null, path);
  }
});

test('non-GET, RSC and signed-in requests bypass the cache', () => {
  assert.equal(isCacheableRequest(new Request('https://jobbrowser.app/')), true);
  assert.equal(isCacheableRequest(new Request('https://jobbrowser.app/api/jobs?limit=5')), true);
  assert.equal(isCacheableRequest(new Request('https://jobbrowser.app/api/health')), true);
  assert.equal(isCacheableRequest(new Request('https://jobbrowser.app/', { method: 'POST' })), false);
  assert.equal(isCacheableRequest(new Request('https://jobbrowser.app/api/jobs', { method: 'POST' })), false);
  assert.equal(isCacheableRequest(new Request('https://jobbrowser.app/', { headers: { rsc: '1' } })), false);
  assert.equal(isCacheableRequest(new Request('https://jobbrowser.app/?_rsc=abc')), false);
  assert.equal(
    isCacheableRequest(new Request('https://jobbrowser.app/', { headers: { cookie: '__Secure-next-auth.session-token=x' } })),
    false
  );
  assert.equal(
    isCacheableRequest(new Request('https://jobbrowser.app/api/jobs', { headers: { authorization: 'Bearer x' } })),
    false
  );
  assert.equal(isCacheableRequest(new Request('https://jobbrowser.app/api/profile')), false);
});

test('a second anonymous GET is served from the edge cache', async () => {
  const cache = memoryCache();
  let calls = 0;
  const next = async () => {
    calls += 1;
    return new Response('<html>home</html>', { status: 200, headers: { 'content-type': 'text/html' } });
  };
  const first = await withPageCache(new Request('https://jobbrowser.app/'), {}, ctx, next, cache);
  assert.equal(first.headers.get('x-jb-cache'), 'MISS');
  await Promise.all(ctx.pending);
  const second = await withPageCache(new Request('https://jobbrowser.app/'), {}, ctx, next, cache);
  assert.equal(second.headers.get('x-jb-cache'), 'HIT');
  assert.equal(await second.text(), '<html>home</html>');
  assert.match(second.headers.get('cache-control') || '', /s-maxage=900/);
  assert.equal(calls, 1);
});

test('errors and responses with cookies are not stored', async () => {
  const cache = memoryCache();
  const missing = async () => new Response('nope', { status: 404 });
  await withPageCache(new Request('https://jobbrowser.app/search?q=x'), {}, ctx, missing, cache);
  const cookie = async () => new Response('ok', { status: 200, headers: { 'set-cookie': 'a=b' } });
  await withPageCache(new Request('https://jobbrowser.app/in'), {}, ctx, cookie, cache);
  await Promise.all(ctx.pending);
  assert.equal(cache.store.size, 0);
});
