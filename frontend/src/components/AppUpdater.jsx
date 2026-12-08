/**
 * Keeps every installed copy of SpendWise on the latest version, without
 * asking the user to do anything.
 *
 * The service worker checks for a new build on start, every 15 minutes, when
 * the app comes back to the foreground and when the connection returns. A new
 * version downloads in the background and is switched to automatically at a
 * moment that cannot lose work:
 *   - right away when the app is in the background or on a screen without a form
 *   - on the next navigation away from a form (Add entry, editing)
 * All data lives in IndexedDB and every save is written before it is
 * confirmed, so reloading never loses an entry; unsynced changes are retried
 * after the reload.
 */
import { useCallback, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { RotateCw } from 'lucide-react';
import { useToast } from './Toast.jsx';

const CHECK_EVERY_MS = 15 * 60 * 1000;
const UPDATED_FLAG = 'spendwise.updated';

/** Screens where the user may be typing something not saved yet. */
export const isFormRoute = (pathname) => /^\/(add|register|login)(\/|$)/.test(pathname) || /^\/transactions\/[^/]+$/.test(pathname) || /^\/loans\/[^/]+\/edit$/.test(pathname);

const dialogOpen = () => Boolean(document.querySelector('[role="dialog"]'));

export default function AppUpdater() {
  const { pathname } = useLocation();
  const toast = useToast();
  const applying = useRef(false);

  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => {
        if (registration.installing || !navigator.onLine) return;
        registration.update().catch(() => {});
      };
      setInterval(check, CHECK_EVERY_MS);
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
      window.addEventListener('online', check);
    },
  });

  const apply = useCallback(() => {
    if (applying.current) return;
    applying.current = true;
    try {
      sessionStorage.setItem(UPDATED_FLAG, '1');
    } catch {
      /* private mode */
    }
    updateServiceWorker(true);
  }, [updateServiceWorker]);

  // Switch to the new version as soon as it is safe.
  useEffect(() => {
    if (!needRefresh) return undefined;
    const safe = () => document.visibilityState === 'hidden' || (!isFormRoute(window.location.pathname) && !dialogOpen());
    if (safe()) {
      apply();
      return undefined;
    }
    const onHidden = () => document.visibilityState === 'hidden' && apply();
    document.addEventListener('visibilitychange', onHidden);
    return () => document.removeEventListener('visibilitychange', onHidden);
  }, [needRefresh, pathname, apply]);

  // After an automatic update, say so once.
  useEffect(() => {
    try {
      if (sessionStorage.getItem(UPDATED_FLAG)) {
        sessionStorage.removeItem(UPDATED_FLAG);
        toast('SpendWise updated to the latest version', { tone: 'update' });
      }
    } catch {
      /* ignore */
    }
  }, [toast]);

  // A deploy removed a lazily loaded file this old copy still points to: reload once.
  useEffect(() => {
    const onPreloadError = (e) => {
      e.preventDefault();
      reloadOnce();
    };
    window.addEventListener('vite:preloadError', onPreloadError);
    return () => window.removeEventListener('vite:preloadError', onPreloadError);
  }, []);

  if (!needRefresh) return null;
  // Only visible while the user is in the middle of a form.
  return (
    <div
      role="status"
      className="animate-sheet fixed inset-x-4 bottom-24 z-40 mx-auto flex max-w-sm items-center gap-3 rounded-lg border border-line bg-card p-2 pl-4 text-sm shadow-[0_8px_24px_rgb(0_0_0/0.08)] lg:bottom-6"
    >
      <RotateCw className="size-4 shrink-0 text-fg-3" strokeWidth={1.5} aria-hidden="true" />
      <span className="flex-1 text-fg-2">Update ready, it installs after this screen</span>
      <button type="button" className="btn btn-secondary btn-sm" onClick={apply}>
        Update now
      </button>
    </div>
  );
}

const RELOAD_FLAG = 'spendwise.chunk-reload';

/** Reload the page, at most once per minute, to pick up a newly deployed version. */
export function reloadOnce() {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_FLAG) || 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(RELOAD_FLAG, String(Date.now()));
  } catch {
    /* ignore */
  }
  window.location.reload();
  return true;
}
