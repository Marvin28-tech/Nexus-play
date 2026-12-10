import React, { useEffect, useState } from 'react';
import {
  Calendar,
  QrCode,
  XCircle,
  Info,
  PlusCircle,
  Bell,
  Trash2,
  Eye,
  ChevronUp,
  CheckCircle2,
  Clock,
  UtensilsCrossed,
  Search,
} from 'lucide-react';
import { api } from '../api/axiosClient';
import { Booking, BookingStatus, SnackOrder, WaitlistEntry } from '../types';
import { CountdownTimer } from '../components/CountdownTimer';
import { BookingPassModal } from '../components/BookingPassModal';
import { useAuth } from '../context/AuthContext';
import { useArenaEvents } from '../hooks/useArenaEvents';
import { formatArenaDateTime, getArenaNowMs, parseArenaWallTime } from '../utils/arenaTime';

function getRefundTier(startTime: string): { pct: number; label: string } {
  const minsLeft = Math.floor((parseArenaWallTime(startTime) - getArenaNowMs()) / 60000);
  if (minsLeft >= 60) return { pct: 100, label: '100% refund' };
  if (minsLeft >= 15) return { pct: 50, label: '50% refund' };
  return { pct: 0, label: 'No refund' };
}

export const MyBookingsPage: React.FC = () => {
  const { refreshUser } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [snackOrders, setSnackOrders] = useState<SnackOrder[]>([]);
  const [selectedPass, setSelectedPass] = useState<Booking | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
  const [statusFilter, setStatusFilter] = useState<'ALL' | BookingStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [extendingId, setExtendingId] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadBookings = (silent = false) => {
    if (!silent) setLoading(true);
    Promise.all([
      api.get<Booking[]>('/bookings/my'),
      api.get<WaitlistEntry[]>('/waitlist/my').catch(() => ({ data: [] as WaitlistEntry[] })),
      api.get<SnackOrder[]>('/snacks/orders/my').catch(() => ({ data: [] as SnackOrder[] })),
    ])
      .then(([bookRes, waitRes, snackRes]) => {
        setBookings(bookRes.data);
        setWaitlist(waitRes.data);
        setSnackOrders(snackRes.data);
      })
      .finally(() => setLoading(false));
  };

  const toggleDetails = (bookingId: number) => {
    setExpandedIds((prev) => ({ ...prev, [bookingId]: !prev[bookingId] }));
  };

  useArenaEvents(() => loadBookings(true));

  useEffect(() => {
    loadBookings();
  }, []);

  const handleCancel = async (booking: Booking) => {
    const tier = getRefundTier(booking.startTime);
    if (tier.pct < 100 && Number(booking.finalPrice) > 0) {
      const ok = window.confirm(
        `Cancelling within ${tier.pct === 50 ? '15–59' : '15'} minutes of start time gives a ${tier.pct}% refund. Continue?`
      );
      if (!ok) return;
    }
    setError(null);
    setMessage(null);
    try {
      await api.post(`/bookings/${booking.id}/cancel`);
      await refreshUser();
      loadBookings(true);
      setMessage(`Booking #${booking.id} cancelled (${tier.label}).`);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not cancel booking';
      setError(msg);
    }
  };

  const handleExtend = async (booking: Booking, extraMinutes: 30 | 60) => {
    setError(null);
    setMessage(null);
    setExtendingId(booking.id);
    try {
      await api.post(`/bookings/${booking.id}/extend`, { extraMinutes });
      await refreshUser();
      loadBookings(true);
      setMessage(`Extended ${booking.stationCode} session by +${extraMinutes} minutes!`);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not extend booking';
      setError(msg);
    } finally {
      setExtendingId(null);
    }
  };

  const handleRemoveWaitlist = async (id: number) => {
    await api.delete(`/waitlist/${id}`);
    loadBookings(true);
  };

  const badgeClass = (status: Booking['status']) => {
    switch (status) {
      case 'CONFIRMED':
        return 'bg-indigo-500/15 text-indigo-700 border-indigo-500/30';
      case 'ACTIVE':
        return 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30';
      case 'COMPLETED':
        return 'bg-slate-700/40 text-slate-700 border-slate-600';
      case 'CANCELLED':
        return 'bg-rose-500/15 text-rose-700 border-rose-500/30';
      case 'NO_SHOW':
        return 'bg-orange-500/15 text-orange-700 border-orange-500/30';
    }
  };

  const statusDetailsText = (status: Booking['status']) => {
    switch (status) {
      case 'ACTIVE':
        return 'ACTIVE — Your gaming session is currently running live.';
      case 'COMPLETED':
        return 'COMPLETED — This booked gaming session has finished.';
      case 'CONFIRMED':
        return 'CONFIRMED — Slot reserved and awaiting booth check-in.';
      case 'CANCELLED':
        return 'CANCELLED — Booking was cancelled and eligible refund processed.';
      case 'NO_SHOW':
        return 'NO-SHOW — Slot was unclaimed past the 15-minute grace period.';
    }
  };

  const statusPriority: Record<Booking['status'], number> = {
    ACTIVE: 0,
    CONFIRMED: 1,
    COMPLETED: 2,
    NO_SHOW: 3,
    CANCELLED: 4,
  };

  const filteredBookings = bookings
    .filter((b) => {
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      const term = searchQuery.trim().toLowerCase();
      if (!term) return true;
      const passCode = b.checkInCode || `NX-${String(b.id).padStart(4, '0')}`;
      const haystack = `${passCode} ${b.playerUsername} ${b.guestName ?? ''} ${b.stationCode} ${
        b.stationName
      }`.toLowerCase();
      return haystack.includes(term);
    })
    .sort((a, b) => {
      const rankDiff = statusPriority[a.status] - statusPriority[b.status];
      if (rankDiff !== 0) return rankDiff;
      return new Date(b.startTime).getTime() - new Date(a.startTime).getTime();
    });

  return (
    <div className="relative min-h-[calc(100vh-4rem)]">

      <div className="relative z-10 max-w-5xl mx-auto px-4 pt-8 sm:pt-10 pb-14">
        <h1 className="text-3xl font-bold text-slate-900 mb-2">
          My Bookings
        </h1>
        <p className="text-sm text-slate-600 mb-4">
          Track upcoming sessions, extend active play, QR entry passes, and waitlist alerts.
        </p>

        <div className="mb-6 rounded-xl border border-[#DCE5F2] bg-white backdrop-blur-md px-4 py-2.5 text-xs text-slate-700 flex items-center gap-2 shadow-lg">
          <Info className="w-4 h-4 text-indigo-600 shrink-0" />
          <span>
            <strong className="text-slate-900">Arena Policy:</strong> Hours 10:00 AM – 11:30 PM • Unclaimed slots auto-release 15m after start • Refunds: ≥60m = 100%, 15–59m = 50%, &lt;15m = 0%.
          </span>
        </div>

        {message && (
          <div className="mb-4 rounded-xl bg-emerald-500/15 backdrop-blur border border-emerald-500/40 px-4 py-3 text-sm text-emerald-700">
            {message}
          </div>
        )}
        {error && (
          <div className="mb-4 rounded-xl bg-rose-500/15 backdrop-blur border border-rose-500/40 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {waitlist.length > 0 && (
          <div className="mb-6 rounded-2xl border border-[#DCE5F2] bg-white backdrop-blur-md p-4 shadow-xl space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Bell className="w-4 h-4 text-amber-600" />
              My Waitlist Alerts ({waitlist.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {waitlist.map((w) => (
                <div
                  key={w.id}
                  className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 text-xs ${
                    w.notified
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700'
                      : 'border-[#DCE5F2] bg-[#F4F7FC] text-slate-700'
                  }`}
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {w.stationCode} — {w.stationName}
                    </div>
                    <div>
                      Date: {w.preferredDate} •{' '}
                      <span className={w.notified ? 'text-emerald-700 font-bold' : 'text-amber-700'}>
                        {w.notified ? 'Slot opened! Go book now' : 'Waiting for opening'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveWaitlist(w.id)}
                    className="p-1.5 rounded-lg hover:bg-[#EEF3FB] text-slate-500 hover:text-rose-700"
                    title="Remove waitlist entry"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {loading ? (
          <div className="text-slate-700">Loading bookings...</div>
        ) : bookings.length === 0 ? (
          <div className="rounded-2xl border border-[#DCE5F2] bg-white backdrop-blur-md p-8 text-center text-slate-700 shadow-xl">
            You have no bookings yet. Head to Stations to reserve your first rig!
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#DCE5F2] bg-white backdrop-blur-md p-4 space-y-3 shadow-xl">
              <div className="flex items-center gap-2 rounded-xl border border-[#CBD7EA] bg-[#F4F7FC] px-3 py-2">
                <Search className="w-4 h-4 text-indigo-600 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by pass code (NX-...), player name, or station..."
                  className="w-full bg-transparent text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-xs text-slate-500 hover:text-slate-900"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(['ALL', 'CONFIRMED', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'NO_SHOW'] as const).map(
                  (st) => {
                    const count =
                      st === 'ALL'
                        ? bookings.length
                        : bookings.filter((item) => item.status === st).length;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                          statusFilter === st
                            ? 'bg-indigo-600 border-indigo-400 text-white shadow'
                            : 'bg-[#F4F7FC] border-[#DCE5F2] text-slate-700 hover:text-slate-900'
                        }`}
                      >
                        {st === 'ALL' ? 'All' : st === 'NO_SHOW' ? 'NO-SHOW' : st} ({count})
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {filteredBookings.length === 0 ? (
              <div className="rounded-2xl border border-[#DCE5F2] bg-white backdrop-blur-md p-6 text-center text-sm text-slate-700 shadow-xl">
                No bookings match the selected filter or search.
              </div>
            ) : (
              filteredBookings.map((b) => {
                const passCode = b.checkInCode || `NX-${String(b.id).padStart(4, '0')}`;
                const isExpanded = Boolean(expandedIds[b.id]);
                const matchingSnacks = snackOrders.filter(
                  (order) =>
                    order.stationCode === b.stationCode &&
                    order.createdAt.slice(0, 10) === b.startTime.slice(0, 10)
                );

                return (
                  <div
                    key={b.id}
                    className="rounded-2xl border border-[#DCE5F2] bg-white backdrop-blur-md p-5 shadow-xl space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <img
                          src={
                            b.stationImageUrl ||
                            (b.stationType === 'PC'
                              ? '/images/stations/pc-01.jpg'
                              : b.stationType === 'PS5'
                              ? '/images/stations/ps5-01.jpg'
                              : '/images/stations/vr-01.jpg')
                          }
                          alt={b.stationName}
                          className="w-20 h-14 rounded-xl object-cover border border-[#DCE5F2] bg-[#F4F7FC] shrink-0"
                        />
                        <div className="space-y-1">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#EEF3FB] text-indigo-600">
                              {b.stationCode}
                            </span>
                            <h3 className="font-semibold text-slate-900">{b.stationName}</h3>
                            <span className={`text-xs px-2.5 py-0.5 rounded-full border ${badgeClass(b.status)}`}>
                              {b.status === 'NO_SHOW' ? 'NO-SHOW' : b.status}
                            </span>
                            {b.status !== 'CANCELLED' && b.status !== 'NO_SHOW' && (
                              <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#F4F7FC] border border-[#CBD7EA] text-slate-700">
                                {passCode}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-4 text-xs text-slate-500 flex-wrap">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5" />
                              {formatArenaDateTime(b.startTime)} ({b.durationMinutes} mins •{' '}
                              {b.playerCount ?? 1} {(b.playerCount ?? 1) === 1 ? 'Player' : 'Players'})
                            </span>
                            {(b.status === 'CONFIRMED' || b.status === 'ACTIVE') && (
                              <CountdownTimer startTime={b.startTime} endTime={b.endTime} />
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="text-right mr-1 w-full sm:w-auto flex sm:block items-center justify-between">
                          <div className="font-bold text-slate-900">₹{Number(b.finalPrice).toFixed(2)}</div>
                          {b.usedFreeMinutes > 0 && (
                            <div className="text-xs text-indigo-600">{b.usedFreeMinutes}m pass used</div>
                          )}
                          {b.status === 'CANCELLED' && b.refundedAmount !== undefined && (
                            <div className="text-xs text-emerald-600">
                              Refunded: ₹{Number(b.refundedAmount).toFixed(2)}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleDetails(b.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                            isExpanded
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'bg-[#EEF3FB] hover:bg-indigo-100 border-[#CBD7EA] text-slate-800'
                          }`}
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="w-4 h-4" />
                              Hide Details
                            </>
                          ) : (
                            <>
                              <Eye className="w-4 h-4 text-indigo-600" />
                              Show Details
                            </>
                          )}
                        </button>

                        {b.status === 'ACTIVE' && (
                          <>
                            <button
                              type="button"
                              disabled={extendingId === b.id}
                              onClick={() => handleExtend(b, 30)}
                              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-semibold text-emerald-700 disabled:opacity-50 transition"
                            >
                              <PlusCircle className="w-3.5 h-3.5" />
                              +30m
                            </button>
                            <button
                              type="button"
                              disabled={extendingId === b.id}
                              onClick={() => handleExtend(b, 60)}
                              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-semibold text-emerald-700 disabled:opacity-50 transition"
                            >
                              <PlusCircle className="w-3.5 h-3.5" />
                              +60m
                            </button>
                          </>
                        )}

                        {b.status !== 'CANCELLED' && b.status !== 'NO_SHOW' && (
                          <button
                            onClick={() => setSelectedPass(b)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-600 text-xs font-semibold text-indigo-700 hover:text-white transition"
                          >
                            <QrCode className="w-4 h-4" />
                            QR Pass
                          </button>
                        )}

                        {b.status === 'CONFIRMED' && (() => {
                          const tier = getRefundTier(b.startTime);
                          return (
                            <button
                              onClick={() => handleCancel(b)}
                              title={`Cancellation policy: ${tier.label}`}
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-semibold text-rose-700 transition"
                            >
                              <XCircle className="w-4 h-4" />
                              Cancel ({tier.pct}%)
                            </button>
                          );
                        })()}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="pt-4 border-t border-[#DCE5F2] space-y-4">
                        <div className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            {b.status === 'ACTIVE' ? (
                              <Clock className="w-5 h-5 text-emerald-600 shrink-0" />
                            ) : b.status === 'COMPLETED' ? (
                              <CheckCircle2 className="w-5 h-5 text-sky-600 shrink-0" />
                            ) : (
                              <Info className="w-5 h-5 text-indigo-600 shrink-0" />
                            )}
                            <div>
                              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                Booking Status
                              </div>
                              <div className="text-sm font-semibold text-slate-900">
                                {statusDetailsText(b.status)}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 text-[11px] font-bold shrink-0">
                            <span
                              className={`px-2.5 py-1 rounded-full border ${
                                b.status === 'ACTIVE'
                                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-700'
                                  : 'bg-white border-[#CBD7EA] text-slate-500'
                              }`}
                            >
                              ACTIVE
                            </span>
                            <span className="text-slate-600">/</span>
                            <span
                              className={`px-2.5 py-1 rounded-full border ${
                                b.status === 'COMPLETED'
                                  ? 'bg-sky-500/20 border-sky-400 text-sky-700'
                                  : 'bg-white border-[#CBD7EA] text-slate-500'
                              }`}
                            >
                              COMPLETED
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                          <div className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3.5 space-y-1.5">
                            <div className="font-bold text-slate-800 mb-1">Session Schedule</div>
                            <div className="flex justify-between text-slate-500">
                              <span>Booking ID</span>
                              <span className="text-slate-900 font-mono">#{b.id}</span>
                            </div>
                            <div className="flex justify-between text-slate-500">
                              <span>Station</span>
                              <span className="text-slate-900">
                                {b.stationCode} • {b.stationType}
                              </span>
                            </div>
                            <div className="flex justify-between text-slate-500">
                              <span>Start Time</span>
                              <span className="text-slate-900">{formatArenaDateTime(b.startTime)}</span>
                            </div>
                            <div className="flex justify-between text-slate-500">
                              <span>End Time</span>
                              <span className="text-slate-900">{formatArenaDateTime(b.endTime)}</span>
                            </div>
                            <div className="flex justify-between text-slate-500">
                              <span>Duration &amp; Players</span>
                              <span className="text-slate-900">
                                {b.durationMinutes} mins • {b.playerCount ?? 1}{' '}
                                {(b.playerCount ?? 1) === 1 ? 'Player' : 'Players'}
                              </span>
                            </div>
                          </div>

                          <div className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3.5 space-y-1.5">
                            <div className="font-bold text-slate-800 mb-1">Billing &amp; Pass Info</div>
                            <div className="flex justify-between text-slate-500">
                              <span>Check-In Pass Code</span>
                              <span className="text-indigo-700 font-mono font-bold">{passCode}</span>
                            </div>
                            <div className="flex justify-between text-slate-500">
                              <span>Base Price</span>
                              <span className="text-slate-900">₹{Number(b.basePrice).toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between text-slate-500">
                              <span>Discount / Free Mins</span>
                              <span className="text-indigo-700">
                                -₹{Number(b.discountApplied).toFixed(2)}
                                {b.usedFreeMinutes > 0 ? ` (${b.usedFreeMinutes}m)` : ''}
                              </span>
                            </div>
                            <div className="flex justify-between text-slate-500">
                              <span>Payment Source</span>
                              <span className="text-slate-900">{b.paymentSource || 'WALLET'}</span>
                            </div>
                            <div className="flex justify-between text-slate-800 font-bold pt-1 border-t border-[#DCE5F2]">
                              <span>Total Paid</span>
                              <span className="text-emerald-600">₹{Number(b.finalPrice).toFixed(2)}</span>
                            </div>
                          </div>
                        </div>

                        {(b.status === 'CANCELLED' || b.status === 'NO_SHOW') && (
                          <div className="rounded-xl border border-rose-500/25 bg-rose-50 p-3.5 text-xs space-y-1">
                            <div className="font-bold text-rose-700">Refund Details</div>
                            {b.status === 'CANCELLED' ? (
                              <div className="flex flex-wrap items-center justify-between gap-2 text-slate-800">
                                <span>
                                  Refunded Amount:{' '}
                                  <strong className="text-emerald-700">
                                    ₹{Number(b.refundedAmount ?? 0).toFixed(2)}
                                  </strong>{' '}
                                  {Number(b.finalPrice) > 0 && Number(b.refundedAmount ?? 0) > 0
                                    ? `(${Math.round(
                                        (Number(b.refundedAmount ?? 0) / Number(b.finalPrice)) * 100
                                      )}% refunded to NexusWallet)`
                                    : '(0% eligible under <15m cancellation window)'}
                                </span>
                                <span className="text-slate-500">
                                  Net Charged: ₹
                                  {Math.max(
                                    0,
                                    Number(b.finalPrice) - Number(b.refundedAmount ?? 0)
                                  ).toFixed(2)}
                                </span>
                              </div>
                            ) : (
                              <div className="text-orange-300">
                                NO-SHOW — Unclaimed past the 15-minute grace window (₹0.00 refunded).
                              </div>
                            )}
                          </div>
                        )}

                        {matchingSnacks.length > 0 && (
                          <div className="rounded-xl border border-emerald-500/25 bg-emerald-50 p-3.5 space-y-2 text-xs">
                            <div className="flex items-center gap-1.5 font-bold text-emerald-700">
                              <UtensilsCrossed className="w-4 h-4" />
                              Session Snacks &amp; Beverages Add-ons ({b.stationCode})
                            </div>
                            {matchingSnacks.map((order) => (
                              <div
                                key={order.id}
                                className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-500/15 pt-2 text-slate-800"
                              >
                                <span>
                                  <strong className="font-mono text-slate-900">{order.orderCode}</strong>:{' '}
                                  {order.items
                                    .map((it) => `${it.itemName} ×${it.quantity}`)
                                    .join(', ')}
                                </span>
                                <span className="font-semibold text-emerald-700">
                                  ₹{Number(order.totalAmount).toFixed(2)} ({order.status})
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {selectedPass && (
          <BookingPassModal booking={selectedPass} onClose={() => setSelectedPass(null)} />
        )}
      </div>
    </div>
  );
};
