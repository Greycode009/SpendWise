import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ChartColumn, House, ListChecks, Plus, Settings, Users, CloudOff, LogIn, Megaphone, TriangleAlert, X } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import SyncBadge from '../components/SyncBadge.jsx';
import ErrorBoundary from '../components/ErrorBoundary.jsx';
import { useOnline } from '../hooks/useOnline.js';
import { useSession } from '../hooks/useSession.js';
import { useSharing } from '../hooks/useSharing.jsx';
import { appStatus } from '../services/admin.js';
import { cx } from '../utils/format.js';

/** How many invites and payments wait for an answer, shown on the People tab. */
function NavCount({ floating = false }) {
  const { attention } = useSharing();
  if (!attention) return null;
  return (
    <span
      className={cx(
        'num grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[11px] leading-none font-medium text-accent-fg',
        floating ? 'absolute -top-1.5 -right-2.5' : 'ml-auto',
      )}
    >
      {attention}
      <span className="sr-only"> waiting for you</span>
    </span>
  );
}

const NAV = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/transactions', label: 'Activity', icon: ListChecks },
  { to: '/people', label: 'People', icon: Users },
  { to: '/analytics', label: 'Insights', icon: ChartColumn },
];

function Sidebar() {
  const user = useSession()?.user;
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-sunken px-4 py-6 lg:flex print:hidden">
      <Link to="/" className="flex h-8 items-center px-2" aria-label="SpendWise home">
        <Logo />
      </Link>
      <Link to="/add" className="btn btn-primary mt-8 h-10 w-full">
        <Plus className="size-[18px]" strokeWidth={1.75} aria-hidden="true" /> Add entry
      </Link>
      <nav className="mt-6 flex flex-col gap-1" aria-label="Main">
        {[...NAV, { to: '/settings', label: 'Settings', icon: Settings }].map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cx(
                'relative flex h-9 items-center gap-3 rounded-lg px-3 text-[15px] transition-colors duration-150 ease-out',
                isActive
                  ? "bg-card font-medium text-fg shadow-[0_1px_2px_rgb(0_0_0/0.05)] ring-1 ring-line before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-accent before:content-[''] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]"
                  : 'text-fg-2 hover:bg-raised hover:text-fg',
              )
            }
          >
            <Icon className="size-[18px]" strokeWidth={1.5} aria-hidden="true" />
            {label}
            {to === '/people' && <NavCount />}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto space-y-2">
        <SyncBadge />
        {user && <p className="truncate px-2 text-sm text-fg-3">{user.email}</p>}
      </div>
    </aside>
  );
}

function BottomNav() {
  const items = [NAV[0], NAV[1], null, NAV[2], NAV[3]];
  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card lg:hidden print:hidden" aria-label="Main">
      <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center">
        {items.map((item) =>
          item ? (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cx(
                  'relative flex h-full flex-col items-center justify-center gap-1 text-xs transition-colors duration-150 ease-out',
                  isActive ? 'font-medium text-fg' : 'text-fg-3 hover:text-fg-2',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <span className="absolute top-0 h-[3px] w-8 rounded-b-full bg-accent" aria-hidden="true" />}
                  <span className="relative">
                    <item.icon className="size-[22px]" strokeWidth={isActive ? 1.75 : 1.5} aria-hidden="true" />
                    {item.to === '/people' && <NavCount floating />}
                  </span>
                  {item.label}
                </>
              )}
            </NavLink>
          ) : (
            <div key="add" className="flex justify-center">
              <Link
                to="/add"
                aria-label="Add entry"
                className="grid size-12 place-items-center rounded-xl bg-primary text-primary-fg transition-transform duration-150 ease-out active:scale-[0.97]"
              >
                <Plus className="size-6" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
          ),
        )}
      </div>
    </nav>
  );
}

const DISMISSED_KEY = 'spendwise.announcement.dismissed';

/** The admin's announcement, fetched when the app opens and whenever it comes back online. */
function useAnnouncement(online) {
  const [announcement, setAnnouncement] = useState(null);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISSED_KEY);
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (!online) return undefined;
    let live = true;
    appStatus()
      .then((s) => live && setAnnouncement(s.announcement))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [online]);
  const dismiss = () => {
    setDismissed(announcement.text);
    try {
      localStorage.setItem(DISMISSED_KEY, announcement.text);
    } catch {
      /* ignore */
    }
  };
  return announcement && announcement.text !== dismissed ? { ...announcement, dismiss } : null;
}

function Banners() {
  const online = useOnline();
  const session = useSession();
  const announcement = useAnnouncement(online);
  if (session?.expired) {
    return (
      <Link
        to="/login?reauth=1"
        className="flex items-center justify-center gap-2 border-b border-line bg-warn-soft px-4 py-2 text-center text-sm text-warn"
      >
        <LogIn className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
        Session expired. Your data is safe on this device. Sign in to resume syncing
      </Link>
    );
  }
  if (!online) {
    return (
      <div className="flex items-center justify-center gap-2 border-b border-line bg-raised px-4 py-2 text-center text-sm text-fg-2" role="status">
        <CloudOff className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
        Offline. New entries are saved on this device and sync later
      </div>
    );
  }
  if (announcement) {
    const warn = announcement.tone === 'warn';
    const Icon = warn ? TriangleAlert : Megaphone;
    return (
      <div className={cx('flex items-center gap-2 border-b border-line py-1 pr-1 pl-4 text-sm', warn ? 'bg-warn-soft text-warn' : 'bg-accent-soft text-accent-ink')} role="status">
        <Icon className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
        <p className="flex-1 py-1 text-center">{announcement.text}</p>
        <button type="button" className="btn btn-ghost btn-icon size-8 shrink-0 text-current" onClick={announcement.dismiss} aria-label="Hide announcement">
          <X className="size-4" strokeWidth={1.5} />
        </button>
      </div>
    );
  }
  return null;
}

export default function AppLayout() {
  const { pathname } = useLocation();
  const main = useRef(null);
  const first = useRef(true);
  const hideBottomNav = pathname.startsWith('/add') || /^\/(transactions|loans)\/[^/]+/.test(pathname);

  // Move focus to the new screen after navigation so screen readers announce it.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    main.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="min-h-dvh lg:pl-60 print:pl-0">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-card px-4 py-2 font-medium focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:ring-2 focus:ring-accent"
      >
        Skip to content
      </a>
      <Sidebar />
      <div className="safe-top sticky top-0 z-20 print:hidden">
        <Banners />
      </div>
      <main
        id="main"
        ref={main}
        tabIndex={-1}
        className={cx('mx-auto w-full max-w-6xl px-4 pt-4 outline-none sm:px-6 lg:px-8 lg:pt-8 print:max-w-none print:p-0', hideBottomNav ? 'pb-12' : 'pb-28 lg:pb-12')}
      >
        <ErrorBoundary resetKey={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
      {!hideBottomNav && <BottomNav />}
    </div>
  );
}
