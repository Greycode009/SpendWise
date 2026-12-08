/**
 * Regenerates the favicon and the PWA icons in public/ from the bahi-khata mark
 * in src/brand/mark.js, once per brand colour in src/brand/palettes.js. The
 * default brand's icons go in public/icons, the others in public/icons/<brand>
 * with their own manifest. Renders with Playwright, which the e2e tests already
 * use, so no image library is needed:
 *   npm run icons -w frontend
 * (The generated files are committed, so this is only needed if the mark or a palette changes.)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { markSquare, markSvg } from '../src/brand/mark.js';
import { BRANDS, DEFAULT_BRAND } from '../src/brand/palettes.js';
import { manifestFor } from '../pwa-manifest.js';

writeFileSync('public/favicon.svg', markSvg(DEFAULT_BRAND, 16));
console.log('wrote favicon.svg');

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const brand of Object.keys(BRANDS)) {
  const dir = brand === DEFAULT_BRAND ? 'public/icons' : `public/icons/${brand}`;
  mkdirSync(dir, { recursive: true });
  const out = [
    [markSvg(brand, 14), 192, 'icon-192.png'],
    [markSvg(brand, 14), 512, 'icon-512.png'],
    // Android crops maskable icons to a circle. The knot sits inside the safe zone;
    // the spine and string are meant to run off the edges.
    [markSquare(brand), 512, 'icon-maskable-512.png'],
    [markSquare(brand), 180, 'apple-touch-icon.png'],
  ];
  for (const [art, size, name] of out) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style>${art.replace('<svg ', `<svg width="${size}" height="${size}" `)}`);
    await page.locator('svg').screenshot({ path: `${dir}/${name}`, omitBackground: true });
  }
  if (brand !== DEFAULT_BRAND) writeFileSync(`${dir}/manifest.webmanifest`, JSON.stringify(manifestFor(brand), null, 2));
  console.log('wrote icons for', brand);
}
await browser.close();
