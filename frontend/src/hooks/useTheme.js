import { useSyncExternalStore } from 'react';
import { BRANDS, DEFAULT_BRAND, brandOf } from '../brand/palettes.js';
import { markSvg } from '../brand/mark.js';

const THEME_KEY = 'spendwise.theme';
const BRAND_KEY = 'spendwise.brand';
const listeners = new Set();
const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;

function read(key, fallback, valid) {
  try {
    const v = localStorage.getItem(key);
    return v && valid(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

const isBrowser = typeof window !== 'undefined';
let theme = isBrowser ? read(THEME_KEY, 'system', (v) => ['system', 'light', 'dark'].includes(v)) : 'system';
let brand = isBrowser ? read(BRAND_KEY, DEFAULT_BRAND, (v) => v in BRANDS) : DEFAULT_BRAND;

/** Where an icon file lives for a brand: the default brand's icons sit at the top of /icons. */
export const brandIcon = (id, file) => (id === DEFAULT_BRAND ? `/icons/${file}` : `/icons/${id}/${file}`);

function setLink(rel, href) {
  const link = document.querySelector(`link[rel="${rel}"]`);
  if (link && link.getAttribute('href') !== href) link.setAttribute('href', href);
}

function apply() {
  const root = document.documentElement;
  const dark = theme === 'dark' || (theme === 'system' && media?.matches);
  root.classList.toggle('dark', Boolean(dark));
  if (brand === DEFAULT_BRAND) delete root.dataset.brand;
  else root.dataset.brand = brand;

  const p = brandOf(brand);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', dark ? p.bar.dark : p.bar.light));
  // The tab icon, the iOS home-screen icon and the install manifest follow the brand,
  // so a new install gets the icon in the chosen colour.
  setLink('icon', `data:image/svg+xml,${encodeURIComponent(markSvg(p, 16))}`);
  setLink('apple-touch-icon', brandIcon(brand, 'apple-touch-icon.png'));
  if (import.meta.env.PROD) setLink('manifest', brand === DEFAULT_BRAND ? '/manifest.webmanifest' : `/icons/${brand}/manifest.webmanifest`);
}

if (isBrowser) {
  apply();
  media?.addEventListener('change', apply);
}

function save(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
  apply();
  listeners.forEach((fn) => fn());
}

export function setTheme(next) {
  theme = next;
  save(THEME_KEY, next);
}

export function setBrand(next) {
  brand = next in BRANDS ? next : DEFAULT_BRAND;
  save(BRAND_KEY, brand);
}

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Theme preference for this device: 'system' | 'light' | 'dark'. */
export function useTheme() {
  return [useSyncExternalStore(subscribe, () => theme, () => 'system'), setTheme];
}

/** Brand colour for this device: a key of BRANDS. */
export function useBrand() {
  return [useSyncExternalStore(subscribe, () => brand, () => DEFAULT_BRAND), setBrand];
}
