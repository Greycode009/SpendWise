import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import AppLayout from './layouts/AppLayout.jsx';
import AppUpdater from './components/AppUpdater.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import Splash from './components/Splash.jsx';
import { ToastProvider } from './components/Toast.jsx';
import { DataProvider } from './hooks/useData.jsx';
import { SharingProvider } from './hooks/useSharing.jsx';
import { useDateStyle } from './hooks/useDateStyle.js';
import { useSession } from './hooks/useSession.js';
import { refreshProfile } from './services/api.js';
import { Login, Register } from './pages/Auth.jsx';
import Dashboard from './pages/Dashboard.jsx';
import AddEntry from './pages/AddEntry.jsx';
import Transactions from './pages/Transactions.jsx';
import TransactionDetail from './pages/TransactionDetail.jsx';
import People from './pages/People.jsx';
import PersonDetail from './pages/PersonDetail.jsx';
import LoanDetail from './pages/LoanDetail.jsx';
import LoanEdit from './pages/LoanEdit.jsx';
import Settings from './pages/Settings.jsx';
import Categories from './pages/Categories.jsx';
import SyncStatus from './pages/SyncStatus.jsx';
import NotFound from './pages/NotFound.jsx';

// Charts are the heaviest dependency — load the Insights screen on demand.
const Analytics = lazy(() => import('./pages/Analytics.jsx'));
const SharedLedger = lazy(() => import('./pages/SharedLedger.jsx'));
// The admin console is a separate chunk that regular users never download.
const AdminShell = lazy(() => import('./pages/admin/AdminShell.jsx'));
const AdminAccount = lazy(() => import('./pages/admin/Account.jsx'));
const AdminInsights = lazy(() => import('./pages/admin/Insights.jsx'));
const AdminOverview = lazy(() => import('./pages/admin/Overview.jsx'));
const AdminUsers = lazy(() => import('./pages/admin/Users.jsx'));
const AdminUserDetail = lazy(() => import('./pages/admin/UserDetail.jsx'));
const AdminActivity = lazy(() => import('./pages/admin/Activity.jsx'));
const AdminSync = lazy(() => import('./pages/admin/SyncHealth.jsx'));
const AdminSystem = lazy(() => import('./pages/admin/System.jsx'));

function Protected() {
  const session = useSession();
  const location = useLocation();
  if (!session?.user) return <Navigate to="/login" replace state={{ from: location }} />;
  // key: switching accounts remounts everything with the other account's database.
  return (
    <DataProvider key={session.user.id} userId={session.user.id}>
      <SharingProvider>
        <AppLayout />
      </SharingProvider>
    </DataProvider>
  );
}

/** Admin accounts get the console instead of the money app. */
function AdminArea() {
  const session = useSession();
  const location = useLocation();
  if (!session?.user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <AdminShell />;
}

function GuestOnly({ children }) {
  const session = useSession();
  // An expired session may sign in again (reauth) without losing local data.
  if (session?.user && !session.expired) return <Navigate to="/" replace />;
  return children;
}

function Root() {
  const { pathname } = useLocation();
  const session = useSession();
  const isAdmin = session?.user?.role === 'admin';
  useDateStyle(); // re-render every screen when the calendar setting changes

  // Pick up a role change made by another admin since this device signed in.
  const userId = session?.user?.id;
  useEffect(() => {
    if (userId && navigator.onLine) refreshProfile();
  }, [userId]);

  return (
    <ErrorBoundary resetKey={pathname}>
      <Suspense fallback={<Splash />}>
        <Routes>
          <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
          <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
          {isAdmin ? (
            <Route element={<AdminArea />}>
              <Route path="admin" element={<AdminOverview />} />
              <Route path="admin/insights" element={<AdminInsights />} />
              <Route path="admin/users" element={<AdminUsers />} />
              <Route path="admin/users/:id" element={<AdminUserDetail />} />
              <Route path="admin/activity" element={<AdminActivity />} />
              <Route path="admin/sync" element={<AdminSync />} />
              <Route path="admin/system" element={<AdminSystem />} />
              <Route path="admin/account" element={<AdminAccount />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Route>
          ) : (
          <Route element={<Protected />}>
            <Route index element={<Dashboard />} />
            <Route path="add" element={<AddEntry />} />
            <Route path="transactions" element={<Transactions />} />
            <Route path="transactions/:id" element={<TransactionDetail />} />
            <Route path="people" element={<People />} />
            <Route path="people/:id" element={<PersonDetail />} />
            <Route path="loans/:id" element={<LoanDetail />} />
            <Route path="shared/:linkId" element={<SharedLedger />} />
            <Route path="loans/:id/edit" element={<LoanEdit />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="settings" element={<Settings />} />
            <Route path="settings/categories" element={<Categories />} />
            <Route path="sync" element={<SyncStatus />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          )}
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <Root />
        {/* Registered for everyone, signed in or not, so every copy stays up to date. */}
        <AppUpdater />
      </ToastProvider>
    </BrowserRouter>
  );
}
