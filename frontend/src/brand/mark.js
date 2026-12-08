/**
 * The SpendWise mark: a bahi-khata seen from the front. Cloth cover, a darker
 * spine, the edge of the pages, and the string tied across it with a knot.
 * Plain strings so the app, the favicon and the icon script draw the same thing.
 * Colours are a palette from palettes.js, or CSS variables for the in-app logo.
 */
import { brandOf } from './palettes.js';

const PAGE_EDGE = '#fbf3e4';

/** Everything inside the 64×64 tile except the cover. */
export const markArt = ({ deep, string }) => `
  <rect x="15" y="0" width="6" height="64" style="fill:${deep}"/>
  <rect x="55" y="8" width="3.5" height="48" rx="1.5" style="fill:${PAGE_EDGE}" opacity="0.9"/>
  <rect x="21" y="28.5" width="43" height="6" style="fill:${string}"/>
  <path d="M43.5 33.5c-1.6 5-4.2 8.8-8 11.5M44.5 33.5c1.4 5 3.6 8.8 7 11.5" fill="none" style="stroke:${string}" stroke-width="3.2" stroke-linecap="round"/>
  <circle cx="44" cy="31.5" r="5.2" style="fill:${string}"/>
  <circle cx="44" cy="31.5" r="1.9" style="fill:${deep}" opacity="0.35"/>`;

/** The in-app logo follows the chosen brand through CSS variables. */
export const LIVE_COLOURS = { cover: 'var(--color-bahi)', deep: 'var(--color-bahi-deep)', string: 'var(--color-string)' };

/** Rounded tile for favicons and pictures of a palette. */
export const markSvg = (brand, rx = 14) => {
  const p = typeof brand === 'string' ? brandOf(brand) : brand;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><clipPath id="t"><rect width="64" height="64" rx="${rx}"/></clipPath><g clip-path="url(#t)"><rect width="64" height="64" style="fill:${p.cover}"/>${markArt(p)}</g></svg>`;
};

/** Full-bleed square for maskable and Apple icons; the platform rounds them. */
export const markSquare = (brand) => {
  const p = brandOf(brand);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" style="fill:${p.cover}"/>${markArt(p)}</svg>`;
};
