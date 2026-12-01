import { isBlockedIngestUrl } from './sources/policy';

/** The stored apply link, unchanged. A missing or blocked link is not rewritten into a search URL. */
export function storedOutboundUrl(applyUrl: string | null | undefined, sourceUrl: string | null | undefined): string | null {
  const raw = (applyUrl || sourceUrl || '').trim();
  if (!/^https?:\/\//i.test(raw)) return null;
  if (isBlockedIngestUrl(raw)) return null;
  return raw;
}
