import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Gamepad2, LogOut, Search, Shield, X } from 'lucide-react';
import { RupeeWalletIcon } from '../RupeeWalletIcon';
import { useAuth } from '../../context/AuthContext';
import { useCmsContent } from '../../context/CmsContext';
import { SiteSearch } from '../SiteSearch';
import { PlayStationPad } from '../PlayStationPad';

const MENU_EASE = [0.76, 0, 0.24, 1] as const;

const menuSlide = {
  initial: { x: 'calc(-100% - 100px)' },
  enter: {
    x: '0%',
    transition: { duration: 0.75, ease: MENU_EASE },
  },
  exit: {
    x: 'calc(-100% - 100px)',
    transition: { duration: 0.75, ease: MENU_EASE },
  },
};

const slideItem = {
  initial: { x: -80, opacity: 0 },
  enter: (i: number) => ({
    x: 0,
    opacity: 1,
    transition: { duration: 0.7, ease: MENU_EASE, delay: 0.05 * i },
  }),
  exit: (i: number) => ({
    x: -80,
    opacity: 0,
    transition: { duration: 0.55, ease: MENU_EASE, delay: 0.04 * i },
  }),
};

const CurvedEdgeRight: React.FC = () => {
  const [height, setHeight] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 800
  );

  useEffect(() => {
    const onResize = () => setHeight(window.innerHeight);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const initialPath = `M-1 0 L-1 ${height} Q180 ${height / 2} -1 0`;
  const targetPath = `M-1 0 L-1 ${height} Q-1 ${height / 2} -1 0`;

  return (
    <svg
      className="hidden sm:block absolute top-0 -right-[99px] w-[100px] h-full fill-white stroke-none pointer-events-none"
      aria-hidden="true"
    >
      <motion.path
        initial={{ d: initialPath }}
        animate={{
          d: targetPath,
          transition: { duration: 0.9, ease: MENU_EASE },
        }}
        exit={{
          d: initialPath,
          transition: { duration: 0.75, ease: MENU_EASE },
        }}
      />
    </svg>
  );
};

export const Header: React.FC = () => {
  const { user, logout } = useAuth();
  const { cms } = useCmsContent();
  const location = useLocation();
  const navigate = useNavigate();
  const [isActive, setIsActive] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  useEffect(() => {
    setIsActive(false);
    setMobileSearchOpen(false);
  }, [location.pathname, location.search]);

  if (!user) return null;

  const navItems = [
    { title: 'Intro & Games', href: '/' },
    { title: 'Arena Stations', href: '/stations' },
    { title: 'Snacks & Drinks', href: '/snacks' },
    { title: 'My Bookings', href: '/bookings' },
    { title: 'NexusPass', href: '/memberships' },
    { title: 'NexusWallet', href: '/wallet' },
    { title: 'Contact Us', href: '/contact' },
    ...(user.role === 'ADMIN' || user.role === 'STAFF'
      ? [{ title: 'Admin Console', href: '/admin' }]
      : []),
  ];

  return (
    <>
      {/* Unified Sticky Top Header Bar (zero overlap over page headings or buttons) */}
      <header className="sticky top-0 z-50 border-b border-[#DCE5F2] bg-white/95 backdrop-blur-xl shadow-sm shadow-sky-950/5">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen(false);
                setIsActive((prev) => !prev);
              }}
              aria-label={isActive ? 'Close curved menu' : 'Open curved menu'}
              title="Menu"
              className="w-10 h-10 rounded-full bg-indigo-600 hover:bg-indigo-500 shadow-md shadow-indigo-600/25 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <div className="relative w-5 h-3.5 flex flex-col justify-between items-center">
                <span
                  className={`block h-0.5 w-5 bg-white rounded-full transition-transform duration-300 origin-center ${
                    isActive ? 'translate-y-[6px] rotate-45' : ''
                  }`}
                />
                <span
                  className={`block h-0.5 w-5 bg-white rounded-full transition-opacity duration-200 ${
                    isActive ? 'opacity-0' : 'opacity-100'
                  }`}
                />
                <span
                  className={`block h-0.5 w-5 bg-white rounded-full transition-transform duration-300 origin-center ${
                    isActive ? '-translate-y-[6px] -rotate-45' : ''
                  }`}
                />
              </div>
            </button>

            <Link
              to="/"
              className="flex items-center gap-1.5 font-extrabold tracking-tight text-base sm:text-lg text-slate-900 shrink-0"
            >
              <Gamepad2 className="w-5 h-5 sm:w-6 sm:h-6 text-indigo-600" />
              <span>
                Nexus<span className="text-sky-600">Play</span>
              </span>
            </Link>
          </div>

          <div className="hidden sm:flex flex-1 justify-center px-2">
            <SiteSearch variant="inline" />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsActive(false);
                setMobileSearchOpen((prev) => !prev);
              }}
              aria-label={mobileSearchOpen ? 'Close search' : 'Open search'}
              className="sm:hidden p-2 rounded-full border border-[#CBD7EA] bg-white text-slate-700 hover:bg-[#EEF3FB]"
            >
              {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
            </button>

            <PlayStationPad />

            <Link
              to="/wallet"
              title="NexusWallet Balance"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/15 text-emerald-700 text-xs font-bold transition"
            >
              <RupeeWalletIcon className="w-4 h-4 shrink-0" />
              <span>₹{Number(user.walletBalance).toFixed(0)}</span>
            </Link>

            {(user.role === 'ADMIN' || user.role === 'STAFF') && (
              <Link
                to="/admin"
                className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-xs font-bold transition ${
                  location.pathname.startsWith('/admin')
                    ? 'border-amber-500 bg-amber-500 text-white'
                    : 'border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                Admin
              </Link>
            )}
          </div>
        </div>

        {mobileSearchOpen && (
          <div className="sm:hidden border-t border-[#DCE5F2] bg-white px-3 py-2.5">
            <SiteSearch variant="inline" />
          </div>
        )}
      </header>

      <AnimatePresence mode="wait">
        {isActive && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35 }}
              onClick={() => setIsActive(false)}
              className="fixed inset-x-0 top-16 bottom-0 z-40 bg-slate-900/25 backdrop-blur-[2px]"
            />

            <motion.aside
              variants={menuSlide}
              initial="initial"
              animate="enter"
              exit="exit"
              className="fixed top-16 left-0 z-40 h-[calc(100dvh-4rem)] w-full max-w-sm bg-white text-slate-900 shadow-2xl border-r border-[#DCE5F2]"
            >
              <CurvedEdgeRight />

              <div className="relative z-10 h-full flex flex-col justify-between px-7 sm:px-9 pt-8 pb-8 overflow-y-auto">
                <div>
                  <div className="border-b border-slate-200 pb-2.5 mb-5 text-[11px] font-bold uppercase tracking-widest text-slate-500">
                    NexusPlay Navigation
                  </div>

                  <nav className="flex flex-col gap-2">
                    {navItems.map((item, idx) => {
                      const active = location.pathname === item.href;
                      return (
                        <motion.div
                          key={item.href}
                          custom={idx}
                          variants={slideItem}
                          initial="initial"
                          animate="enter"
                          exit="exit"
                          className="relative flex items-center"
                        >
                          <span
                            className={`absolute -left-4 w-2 h-2 rounded-full bg-indigo-600 transition-transform duration-200 ${
                              active ? 'scale-100' : 'scale-0'
                            }`}
                          />
                          <Link
                            to={item.href}
                            onClick={() => setIsActive(false)}
                            className={`text-xl sm:text-2xl font-bold tracking-tight transition-colors ${
                              active
                                ? 'text-indigo-600'
                                : 'text-slate-800 hover:text-indigo-600'
                            }`}
                          >
                            {item.title}
                          </Link>
                        </motion.div>
                      );
                    })}
                  </nav>
                </div>

                <div className="space-y-4 border-t border-slate-200 pt-5">
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">{user.username}</div>
                      <div className="text-slate-500">
                        Wallet:{' '}
                        <span className="text-emerald-600 font-bold">
                          ₹{Number(user.walletBalance).toFixed(2)}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsActive(false);
                        logout();
                        navigate('/login');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold transition"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <a href={`mailto:${cms.siteInfo.email}`} className="hover:text-indigo-600">
                      {cms.siteInfo.email}
                    </a>
                    <a href={`tel:${cms.siteInfo.phone.replace(/\s+/g, '')}`} className="hover:text-emerald-600">
                      {cms.siteInfo.phone}
                    </a>
                  </div>
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
};

export default Header;
