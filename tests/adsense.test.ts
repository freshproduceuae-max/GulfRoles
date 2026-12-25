import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ADSENSE_CLIENT, ADSENSE_PUBLISHER_ID, ADSENSE_SCRIPT_SRC } from '../lib/adsense';
import { ADSENSE_HEAD_TAG, injectAdSenseHead, withAdSenseHead } from '../lib/adsense-html';

test('ads.txt authorises the AdSense publisher', () => {
  const ads = readFileSync(new URL('../public/ads.txt', import.meta.url), 'utf8').trim();
  assert.equal(ads, `google.com, ${ADSENSE_PUBLISHER_ID}, DIRECT, f08c47fec0942fa0`);
  assert.match(ADSENSE_PUBLISHER_ID, /^pub-\d{16}$/);
  assert.equal(ADSENSE_CLIENT, `ca-${ADSENSE_PUBLISHER_ID}`);
});

test('the AdSense tag is placed in head once and auto ads stay off', () => {
  const html = '<html><head><title>x</title></head><body>b</body></html>';
  const out = injectAdSenseHead(html);
  assert.ok(out.indexOf(ADSENSE_HEAD_TAG) < out.indexOf('</head>'));
  assert.equal(injectAdSenseHead(out), out);
  assert.equal(injectAdSenseHead('no head'), 'no head');
  assert.ok(ADSENSE_SCRIPT_SRC.endsWith(`client=${ADSENSE_CLIENT}`));
  assert.doesNotMatch(ADSENSE_HEAD_TAG, /enable_page_level_ads/);
});

test('only HTML responses are rewritten', async () => {
  const html = await withAdSenseHead(new Response('<html><head></head><body></body></html>', { headers: { 'content-type': 'text/html; charset=utf-8' } }));
  assert.ok((await html.text()).includes(ADSENSE_HEAD_TAG));
  const txt = await withAdSenseHead(new Response('plain', { headers: { 'content-type': 'text/plain' } }));
  assert.equal(await txt.text(), 'plain');
});

test('ad slots stay gated on the client and slot env vars', () => {
  const slot = readFileSync(new URL('../components/monetization/AdSlot.tsx', import.meta.url), 'utf8');
  assert.match(slot, /if \(!client \|\| !slot\) return null;/);
});
