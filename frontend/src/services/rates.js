/**
 * Today's exchange rates from a free public source (also allowed in the CSP).
 * The last answer is kept on the device, so balances that include a ledger in
 * another currency still add up offline.
 */
const RATE_API = 'https://open.er-api.com/v6/latest/';
const KEY = (base) => `spendwise.rates.${base}`;
const FRESH_MS = 6 * 60 * 60 * 1000; // the source updates once a day

/** Rates from `base`: { rates: { CODE: units of CODE per 1 base }, updated: Date | null }. Null when it cannot be fetched. */
export async function fetchRates(base, signal) {
  try {
    const res = await fetch(RATE_API + encodeURIComponent(base), { signal });
    if (!res.ok) return null;
    const body = await res.json();
    if (body?.result !== 'success' || typeof body.rates !== 'object') return null;
    return { rates: body.rates, updated: body.time_last_update_unix ? new Date(body.time_last_update_unix * 1000) : null };
  } catch {
    return null;
  }
}

/** The rates saved on this device for `base`: { rates, fetchedAt } or null. */
export function cachedRates(base) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY(base)));
    return saved?.rates ? saved : null;
  } catch {
    return null;
  }
}

/** Saved rates when they are recent, otherwise fetch and save new ones. Falls back to older saved rates. */
export async function currentRates(base, signal) {
  const saved = cachedRates(base);
  if (saved && Date.now() - saved.fetchedAt < FRESH_MS) return saved;
  const fresh = await fetchRates(base, signal);
  if (!fresh) return saved;
  const entry = { rates: fresh.rates, fetchedAt: Date.now() };
  try {
    localStorage.setItem(KEY(base), JSON.stringify(entry));
  } catch {
    /* storage full or blocked: use them this time only */
  }
  return entry;
}
