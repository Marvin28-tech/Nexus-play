import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  X,
  Clock,
  Sparkles,
  Users,
  Calendar,
  Bell,
  LogIn,
  UserPlus,
  UtensilsCrossed,
  Coffee,
  Plus,
  Minus,
  Wallet,
  Smartphone,
  Banknote,
} from 'lucide-react';
import { api } from '../api/axiosClient';
import {
  BookingQuote,
  SnackItem,
  SnackMenuResponse,
  Station,
  StationAvailability,
  TimeSlotView,
} from '../types';
import { useAuth } from '../context/AuthContext';
import { useArenaEvents } from '../hooks/useArenaEvents';
import { formatArenaClockLabel, getArenaDateStr, subscribeArenaClock, syncArenaClock } from '../utils/arenaTime';

export interface PendingBookingDraft {
  stationId: number;
  durationMinutes: number;
  playerCount: number;
  selectedDate: string;
  startTime?: string;
  snackCart?: Record<number, number>;
  snackPaymentMethod?: 'WALLET' | 'UPI_QR' | 'CASH';
}

export const PENDING_BOOKING_STORAGE_KEY = 'nexusplay_pending_booking';

function computeGuestBasePrice(hourlyRate: number, durationMinutes: number, playerCount: number): number {
  let multiplier = 1;
  if (durationMinutes === 30) {
    multiplier = 0.8;
  } else if (durationMinutes > 60) {
    multiplier = 1 + 0.4 * ((durationMinutes - 60) / 30);
  }
  return Number((hourlyRate * multiplier * playerCount).toFixed(2));
}

interface BookingModalProps {
  station: Station;
  initialDraft?: PendingBookingDraft | null;
  onClose: () => void;
  onBooked: () => void;
}

const DURATIONS = [
  { label: '30m', value: 30 },
  { label: '1h', value: 60 },
  { label: '1.5h', value: 90 },
  { label: '2h', value: 120 },
  { label: '3h', value: 180 },
];

export const BookingModal: React.FC<BookingModalProps> = ({
  station,
  initialDraft,
  onClose,
  onBooked,
}) => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const maxCap = station.maxCapacity ?? 1;
  const [clockTick, setClockTick] = useState(0);
  const todayStr = getArenaDateStr(0);
  const tomorrowStr = getArenaDateStr(1);
  const maxDateStr = getArenaDateStr(30);
  const chennaiClockLabel = formatArenaClockLabel();
  void clockTick;

  useEffect(() => {
    const prevToday = todayStr;
    const unsub = subscribeArenaClock(() => {
      setClockTick((t) => t + 1);
      const syncedToday = getArenaDateStr(0);
      setSelectedDate((cur) => (cur === prevToday && syncedToday !== prevToday ? syncedToday : cur));
    });
    syncArenaClock();
    const id = setInterval(() => setClockTick((t) => t + 1), 30_000);
    return () => {
      unsub();
      clearInterval(id);
    };
  }, []);

  const [duration, setDuration] = useState<number>(initialDraft?.durationMinutes ?? 60);
  const [playerCount, setPlayerCount] = useState<number>(
    Math.min(maxCap, Math.max(1, initialDraft?.playerCount ?? 1))
  );
  const [selectedDate, setSelectedDate] = useState<string>(initialDraft?.selectedDate ?? todayStr);
  const [availability, setAvailability] = useState<StationAvailability | null>(null);
  const [slotsLoading, setSlotsLoading] = useState<boolean>(true);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlotView | null>(null);

  const [quote, setQuote] = useState<BookingQuote | null>(null);
  const [snackMenu, setSnackMenu] = useState<SnackItem[]>([]);
  const [snacksLoading, setSnacksLoading] = useState<boolean>(true);
  const [wantsAddons, setWantsAddons] = useState<boolean>(
    Boolean(initialDraft?.snackCart && Object.keys(initialDraft.snackCart).length > 0)
  );
  const [showPastSlots, setShowPastSlots] = useState<boolean>(false);
  const [snackCart, setSnackCart] = useState<Record<number, number>>(initialDraft?.snackCart ?? {});
  const [snackPaymentMethod, setSnackPaymentMethod] = useState<'WALLET' | 'UPI_QR' | 'CASH'>(
    initialDraft?.snackPaymentMethod ?? 'WALLET'
  );
  const [submitting, setSubmitting] = useState(false);
  const [waitlistMsg, setWaitlistMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [authPromptAction, setAuthPromptAction] = useState<'confirm' | 'waitlist' | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useArenaEvents(() => setRefreshTick((t) => t + 1));

  // Load café snacks & beverages for booth add-ons
  useEffect(() => {
    let active = true;
    setSnacksLoading(true);
    api
      .get<SnackMenuResponse>('/snacks')
      .then((res) => {
        if (!active) return;
        setSnackMenu((res.data.items ?? []).filter((item) => item.available));
      })
      .catch(() => {
        if (active) setSnackMenu([]);
      })
      .finally(() => {
        if (active) setSnacksLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const updateSnackQty = (itemId: number, delta: number) => {
    setError(null);
    setWantsAddons(true);
    setSnackCart((prev) => {
      const current = prev[itemId] ?? 0;
      const next = Math.max(0, Math.min(20, current + delta));
      if (next === 0) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: next };
    });
  };

  const selectedSnackLines = snackMenu
    .filter((item) => (snackCart[item.id] ?? 0) > 0)
    .map((item) => ({
      item,
      quantity: snackCart[item.id],
      lineTotal: Number(item.price) * snackCart[item.id],
    }));

  const addonTotal = selectedSnackLines.reduce((sum, l) => sum + l.lineTotal, 0);
  const addonCount = selectedSnackLines.reduce((sum, l) => sum + l.quantity, 0);

  // Load 30-min availability grid for the chosen date & duration (Chennai / IST)
  useEffect(() => {
    let active = true;
    if (refreshTick === 0) {
      setSlotsLoading(true);
    }
    setSlotsError(null);
    api
      .get<StationAvailability>(`/stations/${station.id}/availability`, {
        params: { date: selectedDate, durationMinutes: duration },
      })
      .then((res) => {
        if (!active) return;
        setAvailability(res.data);
        setSelectedSlot((prev) => {
          const targetStart = prev?.startTime ?? initialDraft?.startTime;
          if (targetStart) {
            const kept = res.data.slots.find(
              (s) => s.startTime === targetStart && s.status === 'FREE'
            );
            if (kept) return kept;
          }
          return res.data.slots.find((s) => s.status === 'FREE') ?? null;
        });
      })
      .catch((err: unknown) => {
        if (!active) return;
        setAvailability(null);
        const status = (err as { response?: { status?: number } })?.response?.status;
        setSlotsError(
          status === 404
            ? 'Backend needs a restart to load the new slot-grid API (/availability returned 404).'
            : 'Could not load time slots from the backend server.'
        );
      })
      .finally(() => {
        if (active) setSlotsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [station.id, selectedDate, duration, refreshTick]);

  // Quote respects slot startTime AND playerCount; computes preview locally for guests
  useEffect(() => {
    if (!user) {
      const base = computeGuestBasePrice(Number(station.hourlyRate), duration, playerCount);
      setQuote({
        basePrice: base,
        freeMinutesUsed: 0,
        discountPercent: 0,
        discountApplied: 0,
        finalPrice: base,
        membershipName: null,
        passExpiredBeforeSlot: false,
      });
      return;
    }

    let active = true;
    api
      .get<BookingQuote>('/bookings/quote', {
        params: {
          stationId: station.id,
          durationMinutes: duration,
          playerCount,
          ...(selectedSlot ? { startTime: selectedSlot.startTime } : {}),
        },
      })
      .then((res) => {
        if (active) setQuote(res.data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, station.id, station.hourlyRate, duration, playerCount, selectedSlot]);

  const savePendingDraft = () => {
    const draft: PendingBookingDraft = {
      stationId: station.id,
      durationMinutes: duration,
      playerCount,
      selectedDate,
      ...(selectedSlot ? { startTime: selectedSlot.startTime } : {}),
      ...(addonCount > 0 ? { snackCart, snackPaymentMethod } : {}),
    };
    sessionStorage.setItem(PENDING_BOOKING_STORAGE_KEY, JSON.stringify(draft));
  };

  const goToAuth = (path: '/login' | '/register') => {
    savePendingDraft();
    const summary = selectedSlot
      ? `${station.code} • ${selectedSlot.timeLabel} (${duration}m)`
      : `${station.code} on ${selectedDate}`;
    const reason =
      authPromptAction === 'waitlist'
        ? `Sign in or sign up to join the waitlist for ${summary}.`
        : `Sign in or sign up to confirm your booking for ${summary}.`;
    navigate(path, {
      state: {
        from: `${location.pathname}${location.search}${location.hash}`,
        reason,
      },
    });
  };

  const handleJoinWaitlist = async () => {
    if (!user) {
      setAuthPromptAction('waitlist');
      return;
    }
    setError(null);
    setWaitlistMsg(null);
    try {
      await api.post('/waitlist', {
        stationId: station.id,
        preferredDate: selectedDate,
      });
      setWaitlistMsg(
        `Added to ${station.code} waitlist for ${selectedDate}. You'll get an instant alert if a slot frees up.`
      );
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not join waitlist';
      setError(msg);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot) {
      setError('Select an available time slot first.');
      return;
    }
    if (!user) {
      setError(null);
      setAuthPromptAction('confirm');
      return;
    }

    const slotPrice = Number(quote?.finalPrice ?? 0);
    const walletAddonCost = addonCount > 0 && snackPaymentMethod === 'WALLET' ? addonTotal : 0;
    const totalWalletNeeded = slotPrice + walletAddonCost;
    if (Number(user.walletBalance ?? 0) < totalWalletNeeded) {
      setError(
        `Insufficient NexusWallet balance (need ₹${totalWalletNeeded.toFixed(2)}, have ₹${Number(
          user.walletBalance ?? 0
        ).toFixed(2)}). ${
          walletAddonCost > 0
            ? 'Switch Snacks Add-ons to UPI QR or Cash, or top up your Wallet.'
            : 'Please top up your Wallet first.'
        }`
      );
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await api.post('/bookings', {
        stationId: station.id,
        startTime: selectedSlot.startTime,
        durationMinutes: duration,
        playerCount,
      });

      if (selectedSnackLines.length > 0) {
        await api.post('/snacks/orders', {
          items: selectedSnackLines.map((line) => ({
            snackItemId: line.item.id,
            quantity: line.quantity,
          })),
          stationCode: station.code,
          paymentMethod: snackPaymentMethod,
        });
      }

      sessionStorage.removeItem(PENDING_BOOKING_STORAGE_KEY);
      await refreshUser();
      onBooked();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not complete booking';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const freeSlotsCount = availability?.slots.filter((s) => s.status === 'FREE').length ?? 0;

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[calc(100dvh-1rem)] flex flex-col overflow-hidden rounded-2xl border border-[#DCE5F2] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative h-24 w-full shrink-0 bg-[#F4F7FC]">
          <img
            src={
              station.imageUrl ||
              (station.type === 'PC'
                ? '/images/stations/pc-01.jpg'
                : station.type === 'PS5'
                ? '/images/stations/ps5-01.jpg'
                : '/images/stations/vr-01.jpg')
            }
            alt={station.name}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/35 to-transparent" />
          <div className="absolute bottom-2 left-5 right-12 flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-white/95 border border-[#CBD7EA] text-indigo-700">
              {station.code} • {station.type}
            </span>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white border border-[#CBD7EA] text-indigo-700 shrink-0">
              Chennai • {chennaiClockLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking modal"
            className="absolute top-3 right-3 p-1.5 rounded-lg bg-[#F4F7FC] text-slate-800 hover:bg-[#EEF3FB] hover:text-slate-900 border border-[#CBD7EA]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-3.5 space-y-3.5">
            <div>
              <h2 className="text-lg font-bold text-slate-900 leading-tight">{station.name}</h2>
              <p className="text-xs text-slate-500 mt-0.5">{station.specs}</p>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1.5">
                <Clock className="inline w-4 h-4 mr-1 text-indigo-600" />
                Select Play Duration
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {DURATIONS.map((d) => (
                  <button
                    type="button"
                    key={d.value}
                    onClick={() => setDuration(d.value)}
                    className={`py-2 rounded-xl text-xs font-semibold border transition ${
                      duration === d.value
                        ? 'bg-indigo-600 border-indigo-500 text-white'
                        : 'bg-[#EEF3FB] border-[#CBD7EA] text-slate-700 hover:border-slate-500'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            {maxCap > 1 && (
              <div>
                <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1.5">
                  <Users className="inline w-4 h-4 mr-1 text-indigo-600" />
                  Number of Players (Per-Person Pricing • Max {maxCap})
                </label>
                <div className="flex flex-wrap gap-2">
                  {Array.from({ length: maxCap }, (_, idx) => idx + 1).map((count) => (
                    <button
                      type="button"
                      key={count}
                      onClick={() => setPlayerCount(count)}
                      className={`flex-1 min-w-[90px] py-2 px-2 rounded-xl text-xs font-semibold border transition ${
                        playerCount === count
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'bg-[#EEF3FB] border-[#CBD7EA] text-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {count} {count === 1 ? 'Player' : 'Players'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="text-xs sm:text-sm font-medium text-slate-700 flex items-center gap-1">
                  <Calendar className="w-4 h-4 text-indigo-600" />
                  Date &amp; Time Slot
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayStr)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold border ${
                      selectedDate === todayStr
                        ? 'bg-indigo-600 border-indigo-500 text-white'
                        : 'bg-[#EEF3FB] border-[#CBD7EA] text-slate-700'
                    }`}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(tomorrowStr)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold border ${
                      selectedDate === tomorrowStr
                        ? 'bg-indigo-600 border-indigo-500 text-white'
                        : 'bg-[#EEF3FB] border-[#CBD7EA] text-slate-700'
                    }`}
                  >
                    Tomorrow
                  </button>
                  <input
                    type="date"
                    min={todayStr}
                    max={maxDateStr}
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="rounded-lg border border-[#CBD7EA] bg-[#EEF3FB] px-2 py-1 text-[11px] text-slate-900"
                  />
                </div>
              </div>

              {slotsLoading ? (
                <div className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-4 text-center text-xs text-slate-500">
                  Loading available time slots...
                </div>
              ) : slotsError ? (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-center text-xs text-rose-700">
                  {slotsError}
                </div>
              ) : !availability || availability.slots.length === 0 ? (
                <div className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-4 text-center text-xs text-slate-500">
                  No slots available for this duration/date.
                </div>
              ) : (
                (() => {
                  const pastSlotsCount = availability.slots.filter((s) => s.status === 'PAST').length;
                  const visibleSlots = showPastSlots
                    ? availability.slots
                    : availability.slots.filter((s) => s.status !== 'PAST');

                  return (
                    <div className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-2.5 space-y-2">
                      {visibleSlots.length === 0 ? (
                        <div className="py-4 text-center text-xs text-slate-500">
                          All slots for today have already passed. Try tomorrow or show past slots.
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 max-h-36 overflow-y-auto pr-1">
                          {visibleSlots.map((slot) => {
                            const isFree = slot.status === 'FREE';
                            const isSelected = selectedSlot?.startTime === slot.startTime;
                            return (
                              <button
                                type="button"
                                key={slot.startTime}
                                disabled={!isFree}
                                onClick={() => setSelectedSlot(slot)}
                                title={
                                  slot.status === 'BUFFER'
                                    ? '10-minute cleanup turnaround buffer'
                                    : slot.status === 'BOOKED'
                                    ? 'Already booked'
                                    : slot.status === 'PAST'
                                    ? 'Time passed'
                                    : `Book ${slot.timeLabel}`
                                }
                                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition ${
                                  isSelected
                                    ? 'bg-indigo-600 border-indigo-400 text-white shadow'
                                    : isFree
                                    ? 'bg-[#EEF3FB] border-[#CBD7EA] text-slate-800 hover:border-indigo-500'
                                    : slot.status === 'BOOKED'
                                    ? 'bg-rose-50 border-rose-500/20 text-rose-600/60 line-through cursor-not-allowed'
                                    : slot.status === 'BUFFER'
                                    ? 'bg-amber-50 border-amber-500/25 text-amber-700/70 cursor-not-allowed'
                                    : 'bg-white border-[#DCE5F2] text-slate-600 cursor-not-allowed'
                                }`}
                              >
                                {slot.timeLabel}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 pt-1 border-t border-[#DCE5F2]">
                        <span>Click a highlighted slot • Amber = 10m cleanup buffer</span>
                        <div className="flex items-center gap-3">
                          {pastSlotsCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setShowPastSlots((prev) => !prev)}
                              className="text-indigo-600 hover:underline font-semibold"
                            >
                              {showPastSlots
                                ? 'Hide past slots'
                                : `Show past slots (${pastSlotsCount})`}
                            </button>
                          )}
                          {freeSlotsCount === 0 && (
                            <button
                              type="button"
                              onClick={handleJoinWaitlist}
                              className="inline-flex items-center gap-1 text-amber-700 hover:underline font-semibold"
                            >
                              <Bell className="w-3 h-3" />
                              Join Waitlist
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()
              )}
            </div>

            {/* Snacks & Beverages Add-ons Prompt */}
            <div className="rounded-xl border border-emerald-500/30 bg-[#F4F7FC] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-900">
                    <UtensilsCrossed className="w-4 h-4 text-emerald-600" />
                    Wanna add Snacks &amp; Beverages as Add-ons?
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Delivered hot &amp; chilled straight to {station.code} during your session.
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setWantsAddons(true)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                      wantsAddons
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : 'bg-[#EEF3FB] border-[#CBD7EA] text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    {addonCount > 0 ? `${addonCount} Added (₹${addonTotal.toFixed(0)})` : 'Yes, Add'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWantsAddons(false);
                      setSnackCart({});
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                      !wantsAddons
                        ? 'bg-slate-800 border-slate-800 text-white'
                        : 'bg-[#EEF3FB] border-[#CBD7EA] text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    No Thanks
                  </button>
                </div>
              </div>

              {wantsAddons && (
                <>
                  {snacksLoading ? (
                    <div className="py-3 text-center text-xs text-slate-500">
                      Loading café add-ons...
                    </div>
                  ) : snackMenu.length === 0 ? (
                    <div className="py-2 text-center text-xs text-slate-500">
                      No café add-ons available right now.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {snackMenu.map((item) => {
                        const qty = snackCart[item.id] ?? 0;
                        return (
                          <div
                            key={item.id}
                            className={`rounded-xl border p-2.5 flex items-center gap-3 transition ${
                              qty > 0
                                ? 'border-emerald-500/50 bg-emerald-50'
                                : 'border-[#DCE5F2] bg-white hover:border-[#CBD7EA]'
                            }`}
                          >
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="w-16 h-16 rounded-lg object-cover border border-[#CBD7EA] shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-bold text-slate-900 truncate">
                                  {item.name}
                                </span>
                                <span className="text-xs font-extrabold text-emerald-700 shrink-0">
                                  ₹{Number(item.price).toFixed(0)}
                                </span>
                              </div>
                              <div className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-slate-500">
                                {item.category === 'DRINK' ? (
                                  <Coffee className="w-3 h-3 text-sky-600" />
                                ) : (
                                  <UtensilsCrossed className="w-3 h-3 text-amber-600" />
                                )}
                                {item.category === 'DRINK' ? 'Beverage' : 'Snack'}
                              </div>

                              <div className="mt-2 flex items-center justify-between gap-2">
                                {qty === 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => updateSnackQty(item.id, 1)}
                                    className="w-full py-1 rounded-lg bg-[#EEF3FB] hover:bg-emerald-600 border border-[#CBD7EA] hover:border-emerald-600 text-[11px] font-semibold text-slate-800 hover:text-white transition"
                                  >
                                    + Add ₹{Number(item.price).toFixed(0)}
                                  </button>
                                ) : (
                                  <div className="flex items-center justify-between w-full gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => updateSnackQty(item.id, -1)}
                                      aria-label={`Decrease ${item.name}`}
                                      className="p-1 rounded-lg bg-[#EEF3FB] hover:bg-indigo-100 border border-[#CBD7EA] text-slate-900"
                                    >
                                      <Minus className="w-3 h-3" />
                                    </button>
                                    <span className="text-xs font-bold text-slate-900">
                                      {qty} (₹{(Number(item.price) * qty).toFixed(0)})
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => updateSnackQty(item.id, 1)}
                                      aria-label={`Increase ${item.name}`}
                                      className="p-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white"
                                    >
                                      <Plus className="w-3 h-3" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {addonCount > 0 && (
                    <div className="pt-2 border-t border-[#DCE5F2] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-slate-700">
                        Pay Add-ons via:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { id: 'WALLET' as const, label: 'Wallet', icon: Wallet },
                          { id: 'UPI_QR' as const, label: 'UPI QR', icon: Smartphone },
                          { id: 'CASH' as const, label: 'Counter Cash', icon: Banknote },
                        ].map((m) => {
                          const Icon = m.icon;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setSnackPaymentMethod(m.id)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                                snackPaymentMethod === m.id
                                  ? 'bg-emerald-600/25 border-emerald-400 text-emerald-700'
                                  : 'bg-[#EEF3FB] border-[#CBD7EA] text-slate-500 hover:text-slate-900'
                              }`}
                            >
                              <Icon className="w-3 h-3" />
                              {m.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {quote && (
              <div className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3.5 space-y-1.5 text-sm">
                <div className="flex justify-between text-slate-500">
                  <span>
                    Station Fee ({duration} mins × {playerCount}{' '}
                    {playerCount === 1 ? 'person' : 'people'} • NexusWallet)
                  </span>
                  <span>₹{Number(quote.basePrice).toFixed(2)}</span>
                </div>
                {quote.passExpiredBeforeSlot && (
                  <div className="text-xs text-amber-700">
                    Note: Your NexusPass expires before this selected slot, so standard pricing applies.
                  </div>
                )}
                {quote.membershipName && (
                  <div className="flex justify-between text-indigo-700">
                    <span className="flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      {quote.membershipName}
                      {quote.freeMinutesUsed > 0 ? ` (${quote.freeMinutesUsed}m free)` : ''}
                    </span>
                    <span>-₹{Number(quote.discountApplied).toFixed(2)}</span>
                  </div>
                )}
                {addonCount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>
                      Snacks &amp; Beverages ({addonCount} item{addonCount > 1 ? 's' : ''} •{' '}
                      {snackPaymentMethod === 'WALLET'
                        ? 'Wallet'
                        : snackPaymentMethod === 'UPI_QR'
                        ? 'UPI QR'
                        : 'Counter Cash'}
                      )
                    </span>
                    <span>+₹{addonTotal.toFixed(2)}</span>
                  </div>
                )}
                <div className="border-t border-[#DCE5F2] pt-1.5 flex justify-between font-bold text-base text-slate-900">
                  <span>Total Due</span>
                  <span className="text-emerald-600">
                    ₹{(Number(quote.finalPrice) + addonTotal).toFixed(2)}
                  </span>
                </div>
              </div>
            )}

            {waitlistMsg && (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-700">
                {waitlistMsg}
              </div>
            )}
            {error && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-sm text-rose-700">
                {error}
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-[#DCE5F2] bg-white px-5 py-3 space-y-2.5">
            {authPromptAction && !user ? (
              <div className="rounded-xl border border-indigo-500/40 bg-indigo-50 p-3.5 space-y-2.5">
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {authPromptAction === 'waitlist'
                      ? 'Login or Sign Up to Join Waitlist'
                      : 'Login or Sign Up to Confirm Booking'}
                  </div>
                  <p className="text-xs text-slate-700 mt-0.5">
                    {selectedSlot
                      ? `${station.code} • ${selectedSlot.timeLabel} (${duration}m × ${playerCount} ${
                          playerCount === 1 ? 'player' : 'players'
                        })${
                          addonCount > 0 ? ` + ${addonCount} snack add-on(s)` : ''
                        } — ₹${(Number(quote?.finalPrice ?? 0) + addonTotal).toFixed(2)}`
                      : `${station.code} on ${selectedDate}`}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => goToAuth('/login')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => goToAuth('/register')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Sign Up Free
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthPromptAction(null)}
                    className="px-3 py-2 rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] hover:bg-indigo-100 text-xs text-slate-700"
                  >
                    Back
                  </button>
                </div>
              </div>
            ) : (
              <>
                <p className="text-[11px] text-slate-500 text-center">
                  Arena Hours: 10:00 AM – 11:30 PM • 15m no-show grace • ≥60m: 100% / 15–59m: 50% refund
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] hover:bg-indigo-100 text-sm font-medium text-slate-800 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !selectedSlot}
                    className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-semibold text-sm text-white transition"
                  >
                    {submitting
                      ? 'Booking...'
                      : !selectedSlot
                      ? 'No Free Slot Selected'
                      : user
                      ? addonCount > 0
                        ? `Confirm ${selectedSlot.timeLabel} (${duration}m) + ${addonCount} Add-on${
                            addonCount > 1 ? 's' : ''
                          }${quote ? ` • ₹${(Number(quote.finalPrice) + addonTotal).toFixed(2)}` : ''}`
                        : `Confirm ${selectedSlot.timeLabel} (${duration}m)${
                            quote ? ` • ₹${Number(quote.finalPrice).toFixed(2)}` : ' & Pay'
                          }`
                      : `Book ${selectedSlot.timeLabel} (${duration}m)`}
                  </button>
                </div>
              </>
            )}
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
