import { addDays, formatBS, toBS, todayISO } from '@spendwise/shared';
import { getDateStyle } from '../hooks/useDateStyle.js';

const parse = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Put the English and Bikram Sambat forms together as the date style asks. */
function withBS(iso, ad, { year }) {
  const style = getDateStyle();
  if (style === 'ad') return ad;
  const bs = formatBS(iso, { year });
  if (!bs) return ad; // outside the BS table
  return style === 'bs' ? bs : `${ad} · ${bs}`;
}

/** "2026-09-11" → "11 Sep 2026 · Bhadra 26, 2083" (depends on the date style) */
export function formatDate(iso, opts = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!iso) return '';
  return withBS(iso, parse(iso).toLocaleDateString(undefined, opts), { year: Boolean(opts.year) });
}

/** English date only, whatever the date style. */
export function formatDateAD(iso, opts = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return iso ? parse(iso).toLocaleDateString(undefined, opts) : '';
}

/** Friendly day label for list headers: Today, Yesterday, "Mon 8 Sep · Bhadra 23" */
export function dayLabel(iso, today = todayISO()) {
  if (iso === today) return 'Today';
  if (iso === addDays(today, -1)) return 'Yesterday';
  if (iso === addDays(today, 1)) return 'Tomorrow';
  const sameYear = iso.slice(0, 4) === today.slice(0, 4);
  const ad = parse(iso).toLocaleDateString(undefined, {
    weekday: sameYear ? 'short' : undefined,
    day: 'numeric',
    month: 'short',
    year: sameYear ? undefined : 'numeric',
  });
  return withBS(iso, ad, { year: toBS(iso)?.year !== toBS(today)?.year });
}

/** Short date for a ledger column: "Mangsir 20", or "6 Dec" when dates are English only. */
export function khataDate(iso, { year = false } = {}) {
  const ad = parse(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: year ? 'numeric' : undefined });
  if (getDateStyle() === 'ad') return ad;
  return formatBS(iso, { year }) || ad;
}

/** Today's Bikram Sambat date, "Mangsir 22, 2083", or '' when dates are English only. */
export function bsTodayLabel(today = todayISO()) {
  return getDateStyle() === 'ad' ? '' : formatBS(today);
}

/** "2026-09" → "September 2026" */
export function monthLabel(key, style = 'long') {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: style, year: 'numeric' });
}

/** "in 3 days" / "5 days ago" relative to today (calendar days). */
export function relativeDays(iso, today = todayISO()) {
  const diff = Math.round((parse(iso) - parse(today)) / 86_400_000);
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  if (diff === -1) return 'yesterday';
  return diff > 0 ? `in ${diff} days` : `${-diff} days ago`;
}

export function timeAgo(isoTimestamp) {
  if (!isoTimestamp) return 'never';
  const sec = Math.round((Date.now() - new Date(isoTimestamp).getTime()) / 1000);
  if (sec < 45) return 'just now';
  if (sec < 3600) return `${Math.round(sec / 60)} min ago`;
  if (sec < 86_400) return `${Math.round(sec / 3600)} h ago`;
  return new Date(isoTimestamp).toLocaleDateString();
}

export function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

export const cx = (...classes) => classes.filter(Boolean).join(' ');
