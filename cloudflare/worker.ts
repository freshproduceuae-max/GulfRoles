// Custom Worker entry. OpenNext generates the fetch handler at build time.
// @ts-ignore `.open-next/worker.js` exists only after `opennextjs-cloudflare build`.
import { default as handler } from '../.open-next/worker.js';
import { cronRequestPath } from '../lib/cron/routes';
import { withPageCache } from '../lib/worker-page-cache';
import { renderLiteJobPage } from '../lib/job-page-lite';
import { isCacheableRequest } from '../lib/worker-page-cache';
import { withAdSenseHead } from '../lib/adsense-html';

interface CronEnv {
  CRON_SECRET?: string;
}

export default {
  // Anonymous public pages are served from the edge cache before Next.js runs.
  // On a miss, public job pages use the lightweight renderer to stay under the CPU limit.
  fetch: (request: Request, env: unknown, ctx: { waitUntil: (promise: Promise<unknown>) => void }) =>
    // Runs after the edge cache so cached pages also carry the AdSense tag in <head>.
    withPageCache(request, env, ctx, async (req, e, c) => {
      // Uncached public job pages are built as plain HTML; anything else goes to Next.js.
      const lite = isCacheableRequest(req) ? await renderLiteJobPage(req, c).catch(() => null) : null;
      return lite ?? handler.fetch(req, e, c);
    }).then(withAdSenseHead),

  async scheduled(event: { cron: string }, env: CronEnv, ctx: { waitUntil: (promise: Promise<unknown>) => void }) {
    const path = cronRequestPath(event.cron);
    if (!path || !env.CRON_SECRET) return;
    const request = new Request(`https://jobbrowser.app${path}`, {
      headers: { authorization: `Bearer ${env.CRON_SECRET}` },
    });
    ctx.waitUntil(handler.fetch(request, env, ctx));
  },
};

// Required if the build enables the OpenNext queue or tag cache.
// @ts-ignore generated with the worker
export { DOQueueHandler, DOShardedTagCache } from '../.open-next/worker.js';
