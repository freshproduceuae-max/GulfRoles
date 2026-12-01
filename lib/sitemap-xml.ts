export const SITEMAP_PAGE_SIZE = 5000;

export interface SitemapJob {
  id: string;
  updatedAt: Date;
}

export interface SitemapUrl {
  loc: string;
  lastModified: Date;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function jobPages(count: number): number {
  if (count <= 0) return 0;
  return Math.ceil(count / SITEMAP_PAGE_SIZE);
}

export function renderUrlSet(urls: SitemapUrl[]): string {
  const body = urls
    .map(
      (url) =>
        `<url><loc>${escapeXml(url.loc)}</loc><lastmod>${url.lastModified.toISOString()}</lastmod></url>`
    )
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`;
}

export function renderSitemapIndex(locs: string[]): string {
  const body = locs
    .map((loc) => `<sitemap><loc>${escapeXml(loc)}</loc></sitemap>`)
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</sitemapindex>`;
}
