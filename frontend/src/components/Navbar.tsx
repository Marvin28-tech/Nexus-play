import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Gamepad2,
  Home,
  LogOut,
  Menu,
  PhoneCall,
  Search,
  Shield,
  Ticket,
  Crown,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SiteSearch } from './SiteSearch';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
    setMobileSearchOpen(false);
  }, [location.pathname, location.search]);

  const navLink = (to: string, label: string, Icon: React.ElementType, onClick?: () => void) => {
    const active = location.pathname === to;
    return (
      <Link
        to={to}
        onClick={onClick}
        className={`flex items-center gap-2 px-3 py-2.5 sm:py-2 rounded-lg text-sm font-medium transition ${
          active
            ? 'bg-indigo-600 text-white shadow-sm'
            : 'text-slate-600 hover:bg-indigo-50 hover:text-indigo-700'
        }`}
      >
        <Icon className="w-4 h-4 shrink-0" />
        {label}
      </Link>
    );
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#DCE5F2] bg-white/90 backdrop-blur-xl shadow-sm shadow-sky-950/5">
      <div className="max-w-7xl mx-auto px-3 sm:px-4 h-16 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 shrink-0">
          {!user && (
            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen(false);
                setMobileMenuOpen((prev) => !prev);
              }}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="lg:hidden p-2 rounded-lg border border-[#DCE5F2] bg-[#F8FAFD] text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          )}

          <Link to="/" className="flex items-center gap-2 font-bold text-base sm:text-lg tracking-tight text-slate-900 shrink-0">
            <span className="p-1.5 rounded-lg bg-indigo-600 text-white shadow-sm">
              <Gamepad2 className="w-4 h-4 sm:w-5 sm:h-5" />
            </span>
            Nexus<span className="text-indigo-600">Play</span>
          </Link>
        </div>

        {user ? (
          <>
            <nav className="flex items-center gap-1 overflow-x-auto">
              {navLink('/', 'Home', Home)}
              {navLink('/stations', 'Stations', Gamepad2)}
              {navLink('/snacks', 'Snacks', UtensilsCrossed)}
              {navLink('/bookings', 'My Bookings', Ticket)}
              {navLink('/memberships', 'NexusPass', Crown)}
              {navLink('/wallet', 'Wallet', Wallet)}
              {user.role === 'ADMIN' && navLink('/admin', 'Admin', Shield)}
            </nav>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <Link
                to="/wallet"
                className="px-2.5 sm:px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold"
              >
                ₹{Number(user.walletBalance).toFixed(2)}
              </Link>
              <span className="hidden sm:inline text-sm text-slate-700 font-medium">{user.username}</span>
              <button
                onClick={() => {
                  logout();
                  navigate('/login');
                }}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </>
        ) : (
          <>
            <nav className="hidden lg:flex items-center gap-1">
              {navLink('/', 'Explore', Home)}
              {navLink('/stations', 'Stations', Gamepad2)}
              {navLink('/snacks', 'Snacks', UtensilsCrossed)}
              {navLink('/memberships', 'NexusPass', Crown)}
              {navLink('/contact', 'Contact', PhoneCall)}
            </nav>

            <div className="hidden sm:flex flex-1 justify-center max-w-xs lg:max-w-sm">
              <SiteSearch variant="inline" />
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setMobileSearchOpen((prev) => !prev);
                }}
                aria-label="Toggle search"
                className="sm:hidden p-2 rounded-lg border border-[#DCE5F2] bg-[#F8FAFD] text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition"
              >
                {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
              </button>

              <Link
                to="/login"
                className="px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:text-indigo-700"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="px-3 sm:px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs sm:text-sm font-semibold text-white shadow-sm whitespace-nowrap"
              >
                Sign Up
              </Link>
            </div>
          </>
        )}
      </div>

      {/* Mobile Expandable Search Row (for guest viewports < sm) */}
      {!user && mobileSearchOpen && (
        <div className="sm:hidden border-t border-[#DCE5F2] bg-white px-3 py-2.5">
          <SiteSearch variant="inline" />
        </div>
      )}

      {/* Mobile Slide-Down Navigation Drawer (for guest viewports < lg) */}
      {!user && mobileMenuOpen && (
        <div className="lg:hidden border-t border-[#DCE5F2] bg-white/98 backdrop-blur-xl px-3 py-3 space-y-1 shadow-lg">
          {navLink('/', 'Explore & Games', Home, () => setMobileMenuOpen(false))}
          {navLink('/stations', 'Arena Stations', Gamepad2, () => setMobileMenuOpen(false))}
          {navLink('/snacks', 'Café Snacks & Drinks', UtensilsCrossed, () => setMobileMenuOpen(false))}
          {navLink('/memberships', 'NexusPass Memberships', Crown, () => setMobileMenuOpen(false))}
          {navLink('/contact', 'Contact Arena', PhoneCall, () => setMobileMenuOpen(false))}
        </div>
      )}
    </header>
  );
};
