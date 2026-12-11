/**
 * The admin console: a separate shell from the money app. Admin accounts
 * have no ledger, so there is no Home, sync badge or Add button here, only
 * the screens for running SpendWise.
 */
import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ChartColumn, CloudOff, History, LayoutDashboard, LogIn, RefreshCw, Server, ShieldCheck, Users } from 'lucide-react';
import ErrorBoundary from '../../components/ErrorBoundary.jsx';
import { LogoMark } from '../../components/Logo.jsx';
import { Avatar, EmptyState } from '../../components/ui.jsx';
import { useOnline } from '../../hooks/useOnline.js';
import { useSession } from '../../hooks/useSession.js';
import { cx } from '../../utils/format.js';

const GROUPS = [
  {
    label: 'Manage',
    items: [
      { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/admin/users', label: 'Users', icon: Users },
      { to: '/admin/activity', label: 'Activity', icon: History },
    ],
  },
  {
    label: 'Monitor',
    items: [
      { to: '/admin/insights', label: 'Insights', icon: ChartColumn },
      { to: '/admin/sync', label: 'Sync', icon: RefreshCw },
      { to: '/admin/system', label: 'System', icon: Server },
    ],
  },
];
const ALL = GROUPS.flatMap((g) => g.items);

function Brand() {
  return (
    <Link to="/admin" className="flex items-center gap-2.5" aria-label="SpendWise admin console">
      <LogoMark className="size-8" />
      <span className="leading-tight">
        <span className="block text-[15px] font-medium">SpendWise</span>
        <span className="flex items-center gap-1 text-xs text-fg-3">
          <ShieldCheck className="size-3" strokeWidth={2} aria-hidden="true" />
          Admin console
        </span>
      </span>
    </Link>
  );
}

function Sidebar({ user }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-sunken px-4 py-6 lg:flex print:hidden">
      <div className="px-2">
        <Brand />
      </div>
      <nav className="mt-8 flex flex-col gap-6" aria-label="Admin">
        {GROUPS.map((group) => (
          <div key={group.label}>
            <p className="mb-1 px-3 text-xs font-medium text-fg-3">{group.label}</p>
            <div className="flex flex-col gap-0.5">
              {group.items.map(({ to, label, icon: Icon, end }) => (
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
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <NavLink
        to="/admin/account"
        className={({ isActive }) =>
          cx('mt-auto flex items-center gap-3 rounded-xl p-2 transition-colors duration-150 ease-out', isActive ? 'bg-card ring-1 ring-line' : 'hover:bg-raised')
        }
      >
        <Avatar name={user?.name} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{user?.name}</span>
          <span className="block truncate text-xs text-fg-3">{user?.email}</span>
        </span>
      </NavLink>
    </aside>
  );
}

function TopBar({ user }) {
  return (
    <div className="flex h-14 items-center justify-between border-b border-line bg-card px-4 lg:hidden print:hidden">
      <Brand />
      <Link to="/admin/account" aria-label="Your account" className="rounded-full">
        <Avatar name={user?.name} size="sm" />
      </Link>
    </div>
  );
}

function BottomNav() {
  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card lg:hidden print:hidden" aria-label="Admin">
      <div className="mx-auto grid h-16 max-w-xl grid-cols-6 items-center">
        {ALL.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cx(
                'relative flex h-full min-w-0 flex-col items-center justify-center gap-1 text-[11px] transition-colors duration-150 ease-out',
                isActive ? 'font-medium text-fg' : 'text-fg-3 hover:text-fg-2',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && <span className="absolute top-0 h-[3px] w-8 rounded-b-full bg-accent" aria-hidden="true" />}
                <item.icon className="size-[22px]" strokeWidth={isActive ? 1.75 : 1.5} aria-hidden="true" />
                {item.label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

function Banner({ session }) {
  if (!session?.expired) return null;
  return (
    <Link
      to="/login?reauth=1"
      className="flex items-center justify-center gap-2 border-b border-line bg-warn-soft px-4 py-2 text-center text-sm text-warn"
    >
      <LogIn className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      Session expired. Sign in again to keep managing SpendWise
    </Link>
  );
}

export default function AdminShell() {
  const session = useSession();
  const online = useOnline();
  const { pathname } = useLocation();
  const main = useRef(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    main.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="min-h-dvh lg:pl-64 print:pl-0">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-card px-4 py-2 font-medium focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:ring-2 focus:ring-accent"
      >
        Skip to content
      </a>
      <Sidebar user={session?.user} />
      <div className="safe-top sticky top-0 z-20">
        <TopBar user={session?.user} />
        <Banner session={session} />
      </div>
      <main id="main" ref={main} tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 pt-6 pb-28 outline-none sm:px-6 lg:px-10 lg:pt-10 lg:pb-12 print:max-w-none print:p-0">
        <ErrorBoundary resetKey={pathname}>
          {online || pathname === '/admin/account' ? (
            <Outlet />
          ) : (
            <div className="pt-12">
              <EmptyState icon={CloudOff} title="The console needs a connection" text="Admin screens read live data from the server. Connect to the internet and try again" />
            </div>
          )}
        </ErrorBoundary>
      </main>
      <BottomNav />
    </div>
  );
}
