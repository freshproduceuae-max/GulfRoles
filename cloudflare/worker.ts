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
  // Anonymous public pages and read-only public API endpoints are served from the edge cache
  // before Next.js runs. AdSense head injection runs inside the miss handler so cache HITs
  // return directly without reading/parsing HTML bodies on every request.
  fetch: (request: Request, env: unknown, ctx: { waitUntil: (promise: Promise<unknown>) => void }) =>
    withPageCache(request, env, ctx, async (req, e, c) => {
      // Uncached public job pages are built as plain HTML; anything else goes to Next.js.
      const lite = isCacheableRequest(req) ? await renderLiteJobPage(req, c).catch(() => null) : null;
      const response = lite ?? (await handler.fetch(req, e, c));
      return withAdSenseHead(response);
    }),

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
