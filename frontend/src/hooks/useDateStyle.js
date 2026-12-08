import { useSyncExternalStore } from 'react';

/**
 * Which calendar dates are shown in, for this device:
 *   'both'  "Sat, Dec 6 · Mangsir 20" (default)
 *   'bs'    Bikram Sambat only, "Mangsir 20, 2083"
 *   'ad'    English dates only
 */
const KEY = 'spendwise.dateStyle';
const STYLES = ['both', 'bs', 'ad'];
const listeners = new Set();

function read() {
  try {
    const v = localStorage.getItem(KEY);
    return STYLES.includes(v) ? v : 'both';
  } catch {
    return 'both';
  }
}

let style = typeof window !== 'undefined' ? read() : 'both';

/** The current style, for plain formatting functions outside React. */
export const getDateStyle = () => style;

export function setDateStyle(next) {
  if (!STYLES.includes(next)) return;
  style = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* ignore */
  }
  listeners.forEach((fn) => fn());
}

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function useDateStyle() {
  return [useSyncExternalStore(subscribe, () => style, () => 'both'), setDateStyle];
}
