/** True only when the owner has explicitly opened the site to crawlers. */
export function isSitePublic(): boolean {
  return process.env.SITE_PUBLIC === 'true';
}

export interface RobotsPolicy {
  sitePublic: boolean;
  disallow: string[];
  allow?: string;
  sitemap: string;
}

export function robotsPolicy(baseUrl: string, sitePublic = isSitePublic()): RobotsPolicy {
  const sitemap = `${baseUrl.replace(/\/$/, '')}/sitemap.xml`;
  if (!sitePublic) {
    return { sitePublic: false, disallow: ['/'], sitemap };
  }
  return {
    sitePublic: true,
    allow: '/',
    disallow: ['/admin', '/api', '/_next', '/uploads'],
    sitemap,
  };
}

export const CANONICAL_ORIGIN = 'https://jobbrowser.app';

export function appBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_BASE_URL ||
    process.env.NEXTAUTH_URL ||
    CANONICAL_ORIGIN;
  return toCanonicalOrigin(raw.replace(/\/$/, ''));
}

/** www and the workers.dev host are aliases of the public site. Local and preview hosts stay as given. */
export function toCanonicalOrigin(raw: string): string {
  try {
    const host = new URL(raw).hostname.toLowerCase();
    if (host === 'jobbrowser.app' || host === 'www.jobbrowser.app' || host === 'jobbrowser.jobbrowser.workers.dev') {
      return CANONICAL_ORIGIN;
    }
  } catch {
    return raw;
  }
  return raw;
}

export function canonicalHostRedirect(hostHeader: string | null, pathname: string, search: string): string | null {
  const host = (hostHeader || '').split(':')[0].toLowerCase();
  if (host !== 'www.jobbrowser.app' && host !== 'jobbrowser.jobbrowser.workers.dev') return null;
  return `${CANONICAL_ORIGIN}${pathname}${search}`;
}

export function contactFormUrl(topic?: string): string {
  const base = `${appBaseUrl()}/contact`;
  return topic ? `${base}?topic=${encodeURIComponent(topic)}` : base;
}
