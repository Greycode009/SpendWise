/**
 * The install manifest, one per brand colour. vite.config.js serves the default
 * (Danphe) as /manifest.webmanifest; scripts/generate-icons.mjs writes the others
 * to /icons/<brand>/manifest.webmanifest, and the app points the manifest link at
 * the chosen one so a new install gets the icon in that colour. Same id, so it is
 * the same app whichever colour it was installed in.
 */
import { BRANDS, DEFAULT_BRAND } from './src/brand/palettes.js';

export function manifestFor(brand = DEFAULT_BRAND) {
  const p = BRANDS[brand];
  const dir = brand === DEFAULT_BRAND ? '/icons' : `/icons/${brand}`;
  return {
    id: '/',
    name: 'SpendWise — Personal Finance',
    short_name: 'SpendWise',
    description: 'Offline-first money tracker: income, expenses, lending and borrowing.',
    lang: 'en',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    theme_color: p.bar.light,
    background_color: p.cover,
    categories: ['finance', 'productivity'],
    icons: [
      { src: `${dir}/icon-192.png`, sizes: '192x192', type: 'image/png' },
      { src: `${dir}/icon-512.png`, sizes: '512x512', type: 'image/png' },
      { src: `${dir}/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Add expense', short_name: 'Expense', url: '/add?type=expense', icons: [{ src: `${dir}/icon-192.png`, sizes: '192x192' }] },
      { name: 'Add income', short_name: 'Income', url: '/add?type=income', icons: [{ src: `${dir}/icon-192.png`, sizes: '192x192' }] },
    ],
    screenshots: [
      { src: '/screenshots/mobile-dashboard.png', sizes: '1080x2200', type: 'image/png', form_factor: 'narrow', label: 'Dashboard' },
      { src: '/screenshots/mobile-add.png', sizes: '1080x2200', type: 'image/png', form_factor: 'narrow', label: 'Fast entry' },
      { src: '/screenshots/desktop-dashboard.png', sizes: '1440x900', type: 'image/png', form_factor: 'wide', label: 'Dashboard on desktop' },
    ],
  };
}
