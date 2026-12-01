import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import DeskEssentials, { AMAZON_DISCLOSURE } from '../components/monetization/DeskEssentials';
import { storedOutboundUrl } from '../lib/outbound';
import { jobPages, renderSitemapIndex, renderUrlSet, SITEMAP_PAGE_SIZE } from '../lib/sitemap-xml';

test('a Jooble click uses the stored link and does not invent a search URL', () => {
  const tracked = 'https://jooble.org/j/accountant?utm_source=api&k=abc';
  assert.equal(storedOutboundUrl(tracked, 'https://employer.example/jobs/1'), tracked);
  assert.equal(storedOutboundUrl(null, 'https://jooble.org/j/2'), 'https://jooble.org/j/2');
  assert.equal(storedOutboundUrl('javascript:alert(1)', null), null);
  assert.equal(storedOutboundUrl('', ''), null);
});

test('sitemap pages stay at 5000 urls and an overflow becomes an index', () => {
  assert.equal(SITEMAP_PAGE_SIZE, 5000);
  assert.equal(jobPages(370), 1);
  assert.equal(jobPages(5000), 1);
  assert.equal(jobPages(5001), 2);
  const set = renderUrlSet([{ loc: 'https://jobbrowser.app/jobs/1', lastModified: new Date('2026-12-01T00:00:00Z') }]);
  assert.match(set, /<loc>https:\/\/jobbrowser\.app\/jobs\/1<\/loc>/);
  const index = renderSitemapIndex(['https://jobbrowser.app/sitemap.xml?page=1', 'https://jobbrowser.app/sitemap.xml?page=2']);
  assert.match(index, /<sitemapindex/);
  assert.match(index, /page=2/);
});

test('Amazon essentials render only when the associate tag is set', () => {
  const previous = process.env.NEXT_PUBLIC_AMAZON_TAG;
  delete process.env.NEXT_PUBLIC_AMAZON_TAG;
  assert.equal(renderToStaticMarkup(createElement(DeskEssentials)), '');
  process.env.NEXT_PUBLIC_AMAZON_TAG = 'jobbrowser-21';
  const html = renderToStaticMarkup(createElement(DeskEssentials));
  assert.match(html, /Job seeker essentials/);
  assert.match(html, /Laptop bag/);
  assert.match(html, /rel="nofollow sponsored noopener"/);
  assert.match(html, /tag=jobbrowser-21/);
  assert.match(html, new RegExp(AMAZON_DISCLOSURE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  if (previous === undefined) delete process.env.NEXT_PUBLIC_AMAZON_TAG;
  else process.env.NEXT_PUBLIC_AMAZON_TAG = previous;
});
