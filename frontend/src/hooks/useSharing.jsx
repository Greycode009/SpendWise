/**
 * Loans shared between SpendWise accounts. This is online-only data (it lives in
 * other people's ledgers), so it is fetched from the server instead of synced
 * into this device's database. It refreshes on open, every minute, when the
 * app comes back into view and when the device goes online. The last answer is
 * kept on the device so balances that include shared loans hold offline.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { sharedLoansIn } from '@spendwise/shared';
import { api } from '../services/api.js';
import { cachedRates, currentRates } from '../services/rates.js';
import { readSharing, saveSharing } from '../services/sharingCache.js';
import { useData } from './useData.jsx';
import { useOnline } from './useOnline.js';
import { useSession } from './useSession.js';

const SharingContext = createContext(null);
const EMPTY = { invites: [], links: [], shared: [], incoming: [] };
const REFRESH_MS = 60_000;

export function SharingProvider({ children }) {
  const online = useOnline();
  const session = useSession();
  const { engine } = useData();
  const userId = session?.user?.id;
  const currency = session?.user?.currency || 'NPR';
  const canFetch = online && Boolean(session?.user) && !session?.expired;
  const [data, setData] = useState(() => readSharing(userId));
  const [rates, setRates] = useState(() => cachedRates(currency)?.rates ?? null);

  // Another account signed in on this device: show only what was shared with it.
  const [shownFor, setShownFor] = useState(userId);
  if (shownFor !== userId) {
    setShownFor(userId);
    setData(readSharing(userId));
  }
  const [error, setError] = useState(null);
  const inflight = useRef(null);

  const refresh = useCallback(async () => {
    if (!canFetch) return;
    if (inflight.current) return inflight.current;
    inflight.current = api
      .get('/sharing')
      .then((res) => {
        setData(res.data);
        setError(null);
        saveSharing(userId, res.data);
      })
      .catch((err) => setError(err))
      .finally(() => {
        inflight.current = null;
      });
    return inflight.current;
  }, [canFetch, userId]);

  // Shared ledgers kept in another currency count at today's rate.
  const otherCurrency = (data?.shared || []).some((s) => s.loans.length && s.owner.currency !== currency);
  useEffect(() => {
    if (!otherCurrency) return undefined;
    setRates(cachedRates(currency)?.rates ?? null);
    if (!online) return undefined;
    const ctrl = new AbortController();
    currentRates(currency, ctrl.signal).then((r) => r && !ctrl.signal.aborted && setRates(r.rates));
    return () => ctrl.abort();
  }, [otherCurrency, currency, online]);

  const sharedLoans = useMemo(() => sharedLoansIn(data?.shared, currency, rates), [data, currency, rates]);

  useEffect(() => {
    if (!canFetch) return undefined;
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [canFetch, refresh]);

  /** Run a sharing action, then refresh; `pull` also downloads ledger changes it made. */
  const act = useCallback(
    async (fn, { pull = false } = {}) => {
      const result = await fn(api);
      await refresh();
      if (pull) engine.request(0);
      return result;
    },
    [refresh, engine],
  );

  const value = useMemo(
    () => ({
      ...(data || EMPTY),
      loaded: Boolean(data),
      available: canFetch,
      error,
      refresh,
      act,
      // What needs the user's attention: invites to answer and payments to confirm.
      attention: (data?.invites.length || 0) + (data?.incoming.length || 0),
      // Shared loans from this user's side, in their currency, for balances: { loans, missing }.
      sharedLoans,
    }),
    [data, canFetch, error, refresh, act, sharedLoans],
  );

  return <SharingContext.Provider value={value}>{children}</SharingContext.Provider>;
}

export function useSharing() {
  const ctx = useContext(SharingContext);
  if (!ctx) throw new Error('useSharing must be used inside <SharingProvider>');
  return ctx;
}
