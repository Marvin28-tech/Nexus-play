import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Gamepad2, ChevronDown, UtensilsCrossed } from 'lucide-react';
import './PlayStationPad.css';

/**
 * Compact header popover providing quick PlayStation-symbol shortcuts without
 * floating over page content or action buttons.
 */
export const PlayStationPad: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  if (pathname.startsWith('/admin')) return null;

  const jump = (to: string) => {
    setOpen(false);
    navigate(to);
  };

  return (
    <div ref={containerRef} className="relative hidden md:block select-none">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Toggle Quick Nav"
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold transition ${
          open
            ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
            : 'border-[#CBD7EA] bg-white hover:bg-[#EEF3FB] text-slate-800'
        }`}
      >
        <Gamepad2 className="w-3.5 h-3.5 text-indigo-600" />
        Quick Nav
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-52 rounded-2xl border border-[#DCE5F2] bg-white p-3 shadow-2xl shadow-sky-950/15 z-50">
          <p className="text-[10px] text-slate-500 mb-2.5 leading-tight">
            Tap a button to jump directly to a section:
          </p>

          <div className="flex justify-center py-1 playstation-wrapper">
            <div className="playstation-input" role="navigation" aria-label="Quick navigation pad">
              <div id="cross-input">
                <div id="cross-title">WALLET</div>
                <button
                  id="cross"
                  type="button"
                  title="Go to Wallet"
                  aria-label="Go to Wallet"
                  onClick={() => jump('/wallet')}
                >
                  <p>x</p>
                </button>
              </div>

              <div id="circle-input">
                <div id="circle-title">PASS</div>
                <button
                  id="circle"
                  type="button"
                  title="Go to NexusPass Memberships"
                  aria-label="Go to NexusPass Memberships"
                  onClick={() => jump('/memberships')}
                >
                  <div />
                </button>
              </div>

              <div id="square-input">
                <div id="square-title">BOOKINGS</div>
                <button
                  id="square"
                  type="button"
                  title="Go to My Bookings"
                  aria-label="Go to My Bookings"
                  onClick={() => jump('/bookings')}
                >
                  <div />
                </button>
              </div>

              <div id="triangle-input">
                <div id="triangle-title">STATIONS</div>
                <button
                  id="triangle"
                  type="button"
                  title="Go to Arena Stations"
                  aria-label="Go to Arena Stations"
                  onClick={() => jump('/stations')}
                >
                  <p>△</p>
                </button>
              </div>
            </div>
          </div>

          <div className="mt-2.5 pt-2 border-t border-slate-200 grid grid-cols-2 gap-x-2 gap-y-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => jump('/stations')}
              className="text-left text-slate-700 hover:text-indigo-600 truncate font-medium"
            >
              <span className="text-emerald-600 font-bold">△</span> Stations
            </button>
            <button
              type="button"
              onClick={() => jump('/memberships')}
              className="text-left text-slate-700 hover:text-indigo-600 truncate font-medium"
            >
              <span className="text-rose-600 font-bold">○</span> NexusPass
            </button>
            <button
              type="button"
              onClick={() => jump('/bookings')}
              className="text-left text-slate-700 hover:text-indigo-600 truncate font-medium"
            >
              <span className="text-fuchsia-600 font-bold">□</span> Bookings
            </button>
            <button
              type="button"
              onClick={() => jump('/wallet')}
              className="text-left text-slate-700 hover:text-indigo-600 truncate font-medium"
            >
              <span className="text-sky-600 font-bold">✕</span> Wallet
            </button>
            <button
              type="button"
              onClick={() => jump('/snacks')}
              className="col-span-2 mt-0.5 flex items-center gap-1.5 rounded-lg bg-[#EEF3FB] hover:bg-indigo-50 px-2 py-1 text-left text-slate-800 hover:text-indigo-700 font-semibold"
            >
              <UtensilsCrossed className="w-3 h-3 text-emerald-600 shrink-0" />
              Café Snacks &amp; Drinks
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
