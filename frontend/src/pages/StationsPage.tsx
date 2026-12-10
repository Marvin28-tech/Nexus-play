import React, { useEffect, useState } from 'react';
import {
  Monitor,
  Gamepad,
  Glasses,
  CheckCircle2,
  Wrench,
  Clock,
  Users,
  Bell,
  Crown,
  UtensilsCrossed,
} from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  EditorialSplitCarousel,
  EditorialSplitSlide,
} from '../components/EditorialSplitCarousel';
import { api } from '../api/axiosClient';
import { Station, StationType } from '../types';
import {
  BookingModal,
  PENDING_BOOKING_STORAGE_KEY,
  PendingBookingDraft,
} from '../components/BookingModal';
import { useAuth } from '../context/AuthContext';
import { useArenaEvents } from '../hooks/useArenaEvents';
import { useSiteMediaSlots } from '../hooks/useSiteMediaSlots';
import {
  formatArenaTime,
  getArenaDateStr,
  getArenaNowMs,
  parseArenaWallTime,
  subscribeArenaClock,
} from '../utils/arenaTime';

function fallbackImageFor(type: StationType) {
  if (type === 'PC') return '/images/stations/pc-01.jpg';
  if (type === 'PS5') return '/images/stations/ps5-01.jpg';
  return '/images/stations/vr-01.jpg';
}

function formatRemaining(endIso: string, nowMs: number) {
  const diff = parseArenaWallTime(endIso) - nowMs;
  if (diff <= 0) return null;
  const totalSecs = Math.floor(diff / 1000);
  const hrs = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export const StationsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { resolveSlot } = useSiteMediaSlots();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryType = searchParams.get('type');
  const selectedGame = searchParams.get('game');
  const initialFilter: 'ALL' | StationType =
    queryType === 'PC' || queryType === 'PS5' || queryType === 'VR' ? queryType : 'ALL';

  const [stations, setStations] = useState<Station[]>([]);
  const [filter, setFilter] = useState<'ALL' | StationType>(initialFilter);
  const [selected, setSelected] = useState<Station | null>(null);
  const [pendingDraft, setPendingDraft] = useState<PendingBookingDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => getArenaNowMs());
  const [waitlistNotice, setWaitlistNotice] = useState<string | null>(null);

  useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);

  const loadStations = (silent = false) => {
    if (!silent) setLoading(true);
    api
      .get<Station[]>('/stations')
      .then((res) => {
        setStations(res.data);
        setLoadError(null);
      })
      .catch((err) => {
        const msg =
          err?.response?.data?.message ||
          err?.message ||
          'Unable to load stations right now.';
        setLoadError(msg);
      })
      .finally(() => setLoading(false));
  };

  useArenaEvents(() => loadStations(true));

  useEffect(() => {
    loadStations();
    const unsub = subscribeArenaClock(() => setNowMs(getArenaNowMs()));
    const safetySyncId = setInterval(() => loadStations(true), 30000);
    const tickId = setInterval(() => setNowMs(getArenaNowMs()), 1000);
    return () => {
      unsub();
      clearInterval(safetySyncId);
      clearInterval(tickId);
    };
  }, []);

  const isCurrentlyFull = (s: Station) => {
    if (s.status !== 'AVAILABLE' || !s.occupiedNow) return false;
    if (!s.occupiedUntil) return true;
    return parseArenaWallTime(s.occupiedUntil) > nowMs;
  };

  useEffect(() => {
    if (!user || stations.length === 0) return;
    const raw = sessionStorage.getItem(PENDING_BOOKING_STORAGE_KEY);
    if (!raw) return;
    try {
      const draft = JSON.parse(raw) as PendingBookingDraft;
      const match = stations.find((s) => s.id === draft.stationId);
      if (match) {
        setPendingDraft(draft);
        setSelected(match);
      }
    } catch {
      // Ignore malformed draft
    } finally {
      sessionStorage.removeItem(PENDING_BOOKING_STORAGE_KEY);
    }
  }, [user, stations]);

  const handleQuickWaitlist = async (station: Station) => {
    if (!user) {
      navigate('/login', {
        state: {
          from: `${location.pathname}${location.search}${location.hash}`,
          reason: `Sign in or create an account to join today's waitlist for ${station.code}.`,
        },
      });
      return;
    }
    try {
      await api.post('/waitlist', {
        stationId: station.id,
        preferredDate: getArenaDateStr(0),
      });
      setWaitlistNotice(
        `Joined today's waitlist for ${station.code}. Check My Bookings for live slot alerts.`
      );
    } catch {
      setWaitlistNotice(`Could not join waitlist for ${station.code}.`);
    }
  };

  const visible = filter === 'ALL' ? stations : stations.filter((s) => s.type === filter);

  const totalBooths = visible.length;
  const freeBooths = visible.filter((s) => s.status === 'AVAILABLE' && !isCurrentlyFull(s)).length;
  const totalSeats = visible.reduce((sum, s) => sum + (s.maxCapacity ?? 1), 0);
  const openSeats = visible.reduce(
    (sum, s) => sum + (s.status === 'AVAILABLE' && !isCurrentlyFull(s) ? s.maxCapacity ?? 1 : 0),
    0
  );

  const iconFor = (type: StationType) => {
    if (type === 'PC') return <Monitor className="w-4 h-4 text-indigo-400" />;
    if (type === 'PS5') return <Gamepad className="w-4 h-4 text-sky-400" />;
    return <Glasses className="w-4 h-4 text-fuchsia-400" />;
  };

  const stationOfferSlides: EditorialSplitSlide[] = [
    {
      id: 'extended-play',
      brandBold: 'Extended ',
      brandLight: 'Play',
      eyebrow: 'Extended Play Offer',
      pillLabel: 'Extended Play Offer',
      line1: 'Your gaming session should be intense and effortless.',
      line2:
        'Lock in a 2h or 3h session on RTX 4080 PCs or 4K PS5 Pro booths to unlock gradual hourly savings — plus up to 30% OFF with NexusPass.',
      ctaLabel: 'See Extended Play',
      ctaHref: '#stations-grid',
      secondaryNode: (
        <Link
          to="/memberships"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#257B93] hover:underline"
        >
          <Crown className="w-3.5 h-3.5" />
          Save more with NexusPass
        </Link>
      ),
      accentHex: '#2E8CA6',
      titleColor: 'text-[#257B93]',
      panelBg: 'linear-gradient(135deg, #439EB6 0%, #24788F 100%)',
      watermarkTop: 'EXTENDED',
      watermarkBottom: 'PLAY',
      image: resolveSlot('offer:extended-play', '/images/ads/extended-play-game.jpg'),
      imageAlt: 'Extended Play Featured Game',
      chips: [
        { top: '1 Hour', val: '₹100' },
        { top: '2h • Save ₹20', val: '₹180' },
        { top: '3h • Save ₹40', val: '₹260' },
      ],
    },
    {
      id: 'come-and-play',
      brandBold: 'Come & ',
      brandLight: 'Play',
      eyebrow: 'Chennai Arena • 10 AM – 11:30 PM',
      pillLabel: 'Come & Play • Chennai Arena',
      line1: 'Step into the arena and drop straight into action with zero setup wait.',
      line2:
        'Every 240Hz PC rig, 4-player PS5 Pro lounge booth, and room-scale VR pod is pre-patched with Valorant, CS2, Dota 2, PUBG & GTA — with hot café delivery to your seat.',
      ctaLabel: 'See Arena Booths',
      ctaHref: '#stations-grid',
      secondaryNode: (
        <Link
          to="/snacks"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#127969] hover:underline"
        >
          <UtensilsCrossed className="w-3.5 h-3.5" />
          Explore Café Add-ons
        </Link>
      ),
      accentHex: '#158C7A',
      titleColor: 'text-[#127969]',
      panelBg: 'linear-gradient(135deg, #27A691 0%, #106F61 100%)',
      watermarkTop: 'COME',
      watermarkBottom: 'PLAY',
      image: resolveSlot('offer:come-and-play', '/images/ads/come-and-play-game.jpg'),
      imageAlt: 'Come and Play Featured Game',
      chips: [
        { top: 'PC Rigs', val: '240Hz RTX' },
        { top: 'PS5 Pro', val: '4K 120Hz' },
        { top: 'Kitchen', val: 'Seat Food' },
      ],
    },
  ];

  return (
    <div className="relative min-h-[calc(100vh-4rem)]">

      <div className="relative z-10 max-w-6xl mx-auto px-4 pt-8 sm:pt-10 pb-14">
        {/* Top Advertisement Showcase: Editorial Split Card (Extended Play & Come & Play) */}
        <EditorialSplitCarousel slides={stationOfferSlides} className="mb-8" />

        {selectedGame && (
          <div className="mb-5 rounded-2xl border border-indigo-300 bg-indigo-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm text-indigo-900">
              <Gamepad className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>
                Filtered for <strong className="font-bold">{selectedGame}</strong> — pick an open{' '}
                {filter === 'ALL' ? 'PC or PS5' : filter} booth below to reserve your slot.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                next.delete('game');
                setSearchParams(next);
              }}
              className="text-xs font-semibold text-indigo-700 hover:underline"
            >
              Clear game filter
            </button>
          </div>
        )}

        <div className="rounded-2xl border border-[#DCE5F2] bg-white p-5 shadow-md shadow-sky-950/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Arena Stations</h1>
            <p className="text-slate-600 text-sm mt-1">
              Reserve a PC, PS5 booth, or VR pod
            </p>
          </div>

          <div className="flex items-center gap-2 bg-[#F4F7FC] p-1 rounded-xl border border-[#DCE5F2] w-fit">
            {(['ALL', 'PC', 'PS5', 'VR'] as const).map((t) => (
              <button
                key={t}
                onClick={() => {
                  setFilter(t);
                  const next = new URLSearchParams(searchParams);
                  if (t === 'ALL') next.delete('type');
                  else next.set('type', t);
                  setSearchParams(next);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition ${
                  filter === t ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:text-indigo-700'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {!loading && totalBooths > 0 && (
          <div className="mb-6 rounded-2xl border border-[#DCE5F2] bg-white px-5 py-3.5 shadow-sm flex flex-wrap items-center justify-between gap-4 text-sm">
            <div className="flex items-center gap-2 text-slate-600">
              <Users className="w-4 h-4 text-indigo-600" />
              <span>
                <strong className="text-slate-900">{freeBooths}</strong> of{' '}
                <strong className="text-slate-900">{totalBooths}</strong> booths free right now
              </span>
            </div>
            <div className="text-slate-600">
              Player Capacity Open:{' '}
              <strong className="text-emerald-600">
                {openSeats} / {totalSeats} players
              </strong>
            </div>
          </div>
        )}

        {waitlistNotice && (
          <div className="mb-5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-800 flex items-center justify-between gap-2">
            <span>{waitlistNotice}</span>
            <button
              type="button"
              onClick={() => setWaitlistNotice(null)}
              className="text-xs text-indigo-700 font-semibold hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl bg-white border border-[#DCE5F2] p-6 text-slate-600 shadow-sm">
            Loading stations...
          </div>
        ) : loadError ? (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-6 text-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="font-semibold text-rose-900">Failed to load stations</div>
              <div className="text-xs text-rose-700 mt-1 break-all">{loadError}</div>
            </div>
            <button
              type="button"
              onClick={() => loadStations(false)}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold shrink-0"
            >
              Retry
            </button>
          </div>
        ) : (
          <div id="stations-grid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {visible.map((station) => {
              const inMaintenance = station.status === 'MAINTENANCE';
              const full = !inMaintenance && isCurrentlyFull(station);
              const remaining = full && station.occupiedUntil ? formatRemaining(station.occupiedUntil, nowMs) : null;
              const imgSrc = station.imageUrl || fallbackImageFor(station.type);
              const upcomingCount = station.bookedSlots?.length ?? 0;
              const maxCap = station.maxCapacity ?? 1;
              const activePlayers = station.currentPlayers ?? 0;

              return (
                <div
                  key={station.id}
                  className="group overflow-hidden rounded-2xl border border-[#DCE5F2] bg-white shadow-md shadow-sky-950/5 flex flex-col justify-between hover:border-indigo-400 hover:shadow-xl transition"
                >
                <div>
                  <div className="relative h-44 w-full overflow-hidden bg-slate-900">
                    <img
                      src={imgSrc}
                      alt={station.name}
                      className={`h-full w-full object-cover transition duration-300 ${
                        full ? 'opacity-75' : 'group-hover:scale-105'
                      }`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900/75 via-slate-900/15 to-transparent" />
                    <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/95 backdrop-blur border border-[#DCE5F2] text-xs font-bold text-indigo-700 shadow-sm">
                      {iconFor(station.type)}
                      {station.code}
                    </span>

                    {inMaintenance ? (
                      <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold backdrop-blur bg-amber-50/95 text-amber-800 border border-amber-300 shadow-sm">
                        <Wrench className="w-3.5 h-3.5" />
                        MAINTENANCE
                      </span>
                    ) : full ? (
                      <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold backdrop-blur bg-rose-600/95 text-white border border-rose-400 shadow-sm">
                        <Clock className="w-3.5 h-3.5" />
                        {maxCap > 1 ? `IN USE (${activePlayers}p Private)` : 'FULL'}
                        {station.occupiedUntil ? ` • Free ${formatArenaTime(station.occupiedUntil)}` : ''}
                      </span>
                    ) : (
                      <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold backdrop-blur bg-emerald-50/95 text-emerald-700 border border-emerald-300 shadow-sm">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        AVAILABLE
                      </span>
                    )}
                  </div>

                  <div className="p-5 pb-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-semibold text-slate-900">{station.name}</h3>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F4F7FC] border border-[#DCE5F2] text-[11px] font-medium text-slate-700 shrink-0">
                        <Users className="w-3 h-3 text-indigo-600" />
                        {maxCap === 1 ? '1 Player' : `Up to ${maxCap} Players`}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed mt-1">{station.specs}</p>
                    {full && remaining && (
                      <p className="text-xs font-mono font-semibold text-rose-600 mt-2">
                        Frees up in {remaining}
                      </p>
                    )}
                    {!full && upcomingCount > 0 && (
                      <p className="text-[11px] font-medium text-amber-700 mt-2">
                        {upcomingCount} upcoming slot{upcomingCount > 1 ? 's' : ''} booked
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-5 pb-5 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-lg font-bold text-slate-900">
                      ₹{(Number(station.hourlyRate) * 0.8).toFixed(0)}
                      <span className="text-xs font-normal text-slate-500">/30m</span>
                      <span className="text-slate-300 mx-1">•</span>₹
                      {Number(station.hourlyRate).toFixed(0)}
                      <span className="text-xs font-normal text-slate-500">/hr</span>
                    </div>
                    <div className="text-[10px] text-slate-500">per person • gradual after 1h</div>
                  </div>

                  <div className="flex items-center gap-2">
                    {full && (
                      <button
                        type="button"
                        onClick={() => handleQuickWaitlist(station)}
                        title="Notify me if a slot frees up today"
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-800 transition"
                      >
                        <Bell className="w-3.5 h-3.5" />
                        Notify
                      </button>
                    )}

                    <button
                      disabled={inMaintenance}
                      onClick={() => {
                        setPendingDraft(null);
                        setSelected(station);
                      }}
                      className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
                        inMaintenance
                          ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                          : full
                          ? 'bg-amber-500 hover:bg-amber-400 text-white shadow-sm'
                          : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm'
                      }`}
                    >
                      {inMaintenance ? 'Maintenance' : full ? 'Book Later' : 'Book Slot'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

        {selected && (
          <BookingModal
            station={selected}
            initialDraft={pendingDraft}
            onClose={() => {
              setSelected(null);
              setPendingDraft(null);
            }}
            onBooked={() => {
              setSelected(null);
              setPendingDraft(null);
              loadStations(true);
              navigate('/bookings');
            }}
          />
        )}
      </div>
    </div>
  );
};
