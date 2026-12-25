/**
 * AdSense publisher id for jobbrowser.app (from the Google AdSense welcome email).
 * Public by design: it appears in the page source and in /ads.txt.
 */
export const ADSENSE_PUBLISHER_ID = 'pub-7355040838502191';
export const ADSENSE_CLIENT = `ca-${ADSENSE_PUBLISHER_ID}`;
export const ADSENSE_SCRIPT_SRC = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;
