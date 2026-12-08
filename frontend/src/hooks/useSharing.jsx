/**
 * Loans shared between SpendWise accounts. This is online-only data (it lives in
 * other people's ledgers), so it is fetched from the server instead of synced
 * into this device's database. It refreshes on open, every minute, when the
 * app comes back into view and when the device goes online.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../services/api.js';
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
  const canFetch = online && Boolean(session?.user) && !session?.expired;
  const [data, setData] = useState(null);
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
      })
      .catch((err) => setError(err))
      .finally(() => {
        inflight.current = null;
      });
    return inflight.current;
  }, [canFetch]);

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
    }),
    [data, canFetch, error, refresh, act],
  );

  return <SharingContext.Provider value={value}>{children}</SharingContext.Provider>;
}

export function useSharing() {
  const ctx = useContext(SharingContext);
  if (!ctx) throw new Error('useSharing must be used inside <SharingProvider>');
  return ctx;
}
