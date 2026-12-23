// Renders the link preview card to assets/og-image-v4.jpg (1200x630, ~180 KB
// so WhatsApp and others that cap preview size still show it).
// Usage: node social/render-og.mjs   (requires playwright, and the site served
// at http://localhost:8787, e.g. with `npm run dev:e2e`; set BASE to change it)
// Use a new filename whenever the image changes: /assets/* is served with a
// one-year immutable cache, and X caches cards by image URL.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
await page.goto((process.env.BASE || 'http://localhost:8787') + '/social/og-card.html', { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(2500);
await page.screenshot({ path: path.join(here, '..', 'assets', 'og-image-v4.jpg'), type: 'jpeg', quality: 88 });
await browser.close();
