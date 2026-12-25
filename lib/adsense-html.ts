import { ADSENSE_SCRIPT_SRC } from './adsense';

/**
 * The AdSense site code as a literal tag in <head>.
 * Next.js turns JSX <script src> tags into a client loader call, so the tag is not
 * in the served HTML. The Worker adds it to every HTML page instead, which lets
 * Google's site check find it. Auto ads are not enabled here.
 */
export const ADSENSE_HEAD_TAG = `<script async src="${ADSENSE_SCRIPT_SRC}" crossorigin="anonymous"></script>`;

export function injectAdSenseHead(html: string): string {
  if (html.includes(ADSENSE_HEAD_TAG)) return html;
  const end = html.search(/<\/head\s*>/i);
  if (end === -1) return html;
  return html.slice(0, end) + ADSENSE_HEAD_TAG + html.slice(end);
}

/** Adds the AdSense tag to HTML page responses. Other responses pass through unchanged. */
export async function withAdSenseHead(response: Response): Promise<Response> {
  const type = response.headers.get('content-type') || '';
  if (!type.includes('text/html') || !response.body) return response;
  const html = await response.text();
  const out = injectAdSenseHead(html);
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.delete('etag');
  return new Response(out, { status: response.status, statusText: response.statusText, headers });
}
