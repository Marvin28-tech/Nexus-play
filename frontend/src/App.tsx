import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CmsProvider } from './context/CmsContext';
import { AnnouncementBanner } from './components/AnnouncementBanner';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import CurvedHeader from './components/ui/curved-menu';
import { LiveCafeOrderBanner } from './components/LiveCafeOrderBanner';
import { ScrimmedHeroSplitBg } from './components/ScrimmedHeroSplitBg';
import { syncArenaClock } from './utils/arenaTime';
import { IntroPage } from './pages/IntroPage';
import { StationsPage } from './pages/StationsPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { MembershipsPage } from './pages/MembershipsPage';
import { WalletPage } from './pages/WalletPage';
import { AdminPage } from './pages/AdminPage';
import { ContactPage } from './pages/ContactPage';
import { SnacksPage } from './pages/SnacksPage';

const RequireAuth: React.FC<{ children: React.ReactElement; adminOnly?: boolean }> = ({
  children,
  adminOnly = false,
}) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="p-8 text-slate-400">Loading...</div>;
  if (!user) {
    return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />;
  }
  if (adminOnly && user.role !== 'ADMIN' && user.role !== 'STAFF') return <Navigate to="/" replace />;
  return children;
};

const AppShell: React.FC = () => {
  const { user } = useAuth();

  return (
    <div className="relative min-h-screen flex flex-col bg-[#F4F7FC] text-slate-900 overflow-x-clip">
      <ScrimmedHeroSplitBg />
      {user ? <CurvedHeader /> : <Navbar />}
      <AnnouncementBanner />
      <main className="relative z-10 flex-1">
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/" element={<IntroPage />} />
          <Route path="/stations" element={<StationsPage />} />
          <Route path="/snacks" element={<SnacksPage />} />
          <Route path="/memberships" element={<MembershipsPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route
            path="/bookings"
            element={
              <RequireAuth>
                <MyBookingsPage />
              </RequireAuth>
            }
          />
          <Route
            path="/wallet"
            element={
              <RequireAuth>
                <WalletPage />
              </RequireAuth>
            }
          />
          <Route
            path="/admin"
            element={
              <RequireAuth adminOnly>
                <AdminPage />
              </RequireAuth>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <Footer />
      {user && <LiveCafeOrderBanner />}
    </div>
  );
};

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

export const App: React.FC = () => {
  useEffect(() => {
    syncArenaClock();
    const id = setInterval(() => syncArenaClock(), 300_000);
    return () => clearInterval(id);
  }, []);

  return (
    <AuthProvider>
      <CmsProvider>
        <BrowserRouter>
          <ScrollToTop />
          <AppShell />
        </BrowserRouter>
      </CmsProvider>
    </AuthProvider>
  );
};

export default App;
