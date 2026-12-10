import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Crown,
  Gamepad2,
  Home,
  Layers,
  LogOut,
  Mail,
  Menu,
  Shield,
  Ticket,
  X,
} from 'lucide-react';
import { RupeeWalletIcon } from './RupeeWalletIcon';
import { useAuth } from '../context/AuthContext';

export const Sidebar: React.FC = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [zonesOpen, setZonesOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!user) return null;

  const isActive = (path: string) => location.pathname === path;

  const itemClass = (active: boolean) =>
    `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition whitespace-nowrap ${
      active
        ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
    }`;

  const labelClass =
    'opacity-100 md:opacity-0 md:group-hover/sidebar:opacity-100 transition-opacity duration-150 truncate';

  const navContent = (
    <div className="flex flex-col h-full">
      {/* Sidebar Header / Brand (narrow icon + full logo on unfold) */}
      <div className="h-16 px-3.5 border-b border-slate-800 flex items-center justify-between shrink-0">
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3 font-bold text-lg tracking-tight text-white overflow-hidden"
        >
          <span className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center shrink-0 shadow-md shadow-indigo-600/30">
            <Gamepad2 className="w-5 h-5 text-white" />
          </span>
          <span className={labelClass}>
            Nexus<span className="text-indigo-400">Play</span>
          </span>
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto overflow-x-hidden p-2.5 space-y-1">
        <div
          className={`px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 ${labelClass}`}
        >
          Arena Menu
        </div>

        <Link to="/" onClick={() => setMobileOpen(false)} className={itemClass(isActive('/'))}>
          <Home className="w-5 h-5 shrink-0" />
          <span className={labelClass}>Intro & Games</span>
        </Link>

        <Link
          to="/stations"
          onClick={() => setMobileOpen(false)}
          className={itemClass(isActive('/stations') && !location.search)}
        >
          <Gamepad2 className="w-5 h-5 shrink-0" />
          <span className={`flex-1 flex items-center justify-between gap-2 ${labelClass}`}>
            <span>Stations</span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-[10px] font-bold text-emerald-300">
              LIVE
            </span>
          </span>
        </Link>

        <Link
          to="/bookings"
          onClick={() => setMobileOpen(false)}
          className={itemClass(isActive('/bookings'))}
        >
          <Ticket className="w-5 h-5 shrink-0" />
          <span className={labelClass}>My Bookings</span>
        </Link>

        <Link
          to="/memberships"
          onClick={() => setMobileOpen(false)}
          className={itemClass(isActive('/memberships'))}
        >
          <Crown className="w-5 h-5 shrink-0 text-amber-400" />
          <span className={`flex-1 flex items-center justify-between gap-2 ${labelClass}`}>
            <span>NexusPass</span>
            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-[10px] font-bold text-amber-300">
              PASS
            </span>
          </span>
        </Link>

        <Link
          to="/wallet"
          onClick={() => setMobileOpen(false)}
          className={itemClass(isActive('/wallet'))}
        >
          <RupeeWalletIcon className="w-5 h-5 shrink-0 text-emerald-400" />
          <span className={`flex-1 flex items-center justify-between gap-2 ${labelClass}`}>
            <span>Wallet</span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
              ₹{Number(user.walletBalance).toFixed(0)}
            </span>
          </span>
        </Link>

        <Link
          to="/contact"
          onClick={() => setMobileOpen(false)}
          className={itemClass(isActive('/contact'))}
        >
          <Mail className="w-5 h-5 shrink-0 text-sky-400" />
          <span className={labelClass}>Contact Us</span>
        </Link>

        {/* Collapsible Nav Group (mirrors CoreUI c-nav-group) */}
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setZonesOpen((o) => !o)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-300 hover:bg-slate-800/80 hover:text-white transition whitespace-nowrap"
          >
            <Layers className="w-5 h-5 shrink-0 text-indigo-400" />
            <span className={`flex-1 flex items-center justify-between ${labelClass}`}>
              <span>Arena Zones</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${zonesOpen ? 'rotate-180' : ''}`}
              />
            </span>
          </button>

          {zonesOpen && (
            <div className="mt-1 space-y-0.5 pl-3">
              {[
                { label: 'PC Esports Rigs', type: 'PC' },
                { label: 'PS5 Lounge Booths', type: 'PS5' },
                { label: 'VR Immersion Pods', type: 'VR' },
              ].map((z) => {
                const active =
                  location.pathname === '/stations' && location.search === `?type=${z.type}`;
                return (
                  <Link
                    key={z.type}
                    to={`/stations?type=${z.type}`}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                      active
                        ? 'bg-indigo-600/20 text-indigo-300'
                        : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
                    }`}
                  >
                    <span className="w-4 flex items-center justify-center shrink-0">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          active ? 'bg-indigo-400' : 'bg-slate-500'
                        }`}
                      />
                    </span>
                    <span className={labelClass}>{z.label}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {(user.role === 'ADMIN' || user.role === 'STAFF') && (
          <div className="pt-2">
            <Link
              to="/admin"
              onClick={() => setMobileOpen(false)}
              className={itemClass(isActive('/admin'))}
            >
              <Shield className="w-5 h-5 shrink-0 text-rose-400" />
              <span className={labelClass}>Admin Console</span>
            </Link>
          </div>
        )}
      </nav>

      {/* Bottom Footer (mt-auto) */}
      <div className="mt-auto border-t border-slate-800 p-2.5 space-y-1.5 shrink-0">
        <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800/80 overflow-hidden">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 text-xs font-bold flex items-center justify-center shrink-0 uppercase">
            {user.username.slice(0, 2)}
          </div>
          <div className={`min-w-0 ${labelClass}`}>
            <div className="text-xs font-semibold text-white truncate">{user.username}</div>
            <div className="text-[10px] text-slate-400 uppercase">{user.role}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            logout();
            navigate('/login');
          }}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition whitespace-nowrap"
          title="Sign Out"
        >
          <LogOut className="w-5 h-5 shrink-0" />
          <span className={labelClass}>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Top Bar */}
      <header className="md:hidden sticky top-0 z-40 h-16 border-b border-slate-800 bg-slate-950/95 backdrop-blur pl-4 pr-20 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 font-bold text-lg text-white">
          <span className="p-1.5 rounded-lg bg-indigo-600">
            <Gamepad2 className="w-5 h-5" />
          </span>
          Nexus<span className="text-indigo-400">Play</span>
        </Link>
        <div className="flex items-center gap-2">
          <Link
            to="/wallet"
            className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold"
          >
            ₹{Number(user.walletBalance).toFixed(0)}
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 h-full border-r border-slate-800 bg-slate-900 shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}

      {/* Desktop Unfoldable Narrow-to-Wide Sidebar */}
      <aside className="hidden md:flex fixed top-0 left-0 bottom-0 z-40 w-16 hover:w-64 transition-all duration-200 ease-in-out border-r border-slate-800 bg-slate-900/95 backdrop-blur shadow-2xl group/sidebar overflow-hidden">
        <div className="w-64 h-full">{navContent}</div>
      </aside>
    </>
  );
};
