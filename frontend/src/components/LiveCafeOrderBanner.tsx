import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChefHat, Clock, Flame, UtensilsCrossed, X, XCircle } from 'lucide-react';
import { api } from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';
import { useArenaEvents } from '../hooks/useArenaEvents';
import { SnackOrder, SnackOrderStatus } from '../types';
import { formatArenaDateTime, getArenaNowMs, parseArenaWallTime } from '../utils/arenaTime';

const STATUS_STEPS: Array<{ key: SnackOrderStatus; label: string }> = [
  { key: 'PENDING_PAYMENT', label: 'Placed' },
  { key: 'PAID', label: 'Verified' },
  { key: 'PREPARING', label: 'Preparing' },
  { key: 'DELIVERED', label: 'Delivered' },
];

function stepIndexFor(status: SnackOrderStatus): number {
  switch (status) {
    case 'PENDING_PAYMENT':
      return 0;
    case 'PAID':
      return 1;
    case 'PREPARING':
      return 2;
    case 'DELIVERED':
      return 3;
    case 'CANCELLED':
      return -1;
  }
}

const OPERATION_VIDEOS: Partial<
  Record<
    SnackOrderStatus,
    { src: string; caption: string; borderClass: string; textClass: string }
  >
> = {
  PENDING_PAYMENT: {
    src: '/videos/verifying-payment.mp4',
    caption: 'Verifying payment at reception...',
    borderClass: 'border-amber-400/40',
    textClass: 'text-amber-200',
  },
  PAID: {
    src: '/videos/placing-order.mp4',
    caption: 'Order placed & queued in kitchen...',
    borderClass: 'border-indigo-400/40',
    textClass: 'text-indigo-200',
  },
  PREPARING: {
    src: '/videos/cooking-food.mp4',
    caption: 'Chef is preparing your order...',
    borderClass: 'border-amber-400/45',
    textClass: 'text-amber-200',
  },
  DELIVERED: {
    src: '/videos/order-delivered.mp4',
    caption: 'Delivered to your booth!',
    borderClass: 'border-emerald-400/50',
    textClass: 'text-emerald-200',
  },
};

export const SnackOrderTrackerCard: React.FC<{ order: SnackOrder; compact?: boolean }> = ({
  order,
  compact = false,
}) => {
  const stepIdx = stepIndexFor(order.status);
  const progressPct =
    order.status === 'PENDING_PAYMENT'
      ? 25
      : order.status === 'PAID'
      ? 52
      : order.status === 'PREPARING'
      ? 78
      : order.status === 'DELIVERED'
      ? 100
      : 0;

  const isPreparing = order.status === 'PREPARING';
  const isQueued = order.status === 'PAID';
  const isPendingPay = order.status === 'PENDING_PAYMENT';
  const isDelivered = order.status === 'DELIVERED';
  const isCancelled = order.status === 'CANCELLED';

  return (
    <div
      className={`rounded-2xl border p-4 space-y-3 transition shadow-xl ${
        isDelivered
          ? 'border-emerald-400/50 bg-emerald-50'
          : isPreparing
          ? 'border-amber-400/50 bg-white'
          : isQueued
          ? 'border-indigo-400/45 bg-white'
          : isCancelled
          ? 'border-rose-500/35 bg-rose-50'
          : 'border-[#DCE5F2] bg-white'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#F4F7FC] border border-[#CBD7EA] text-indigo-700 shrink-0">
            {order.orderCode}
          </span>
          <span className="text-xs font-bold text-slate-900 truncate">{order.stationCode}</span>
        </div>

        {isDelivered ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-[11px] font-bold text-emerald-700 shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5" />
            DELIVERED
          </span>
        ) : isPreparing ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-[11px] font-bold text-amber-800 shrink-0 animate-pulse">
            <Flame className="w-3.5 h-3.5 text-orange-400 animate-bounce" />
            PREPARING NOW
          </span>
        ) : isQueued ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/50 text-[11px] font-bold text-indigo-700 shrink-0">
            <ChefHat className="w-3.5 h-3.5 animate-pulse" />
            SENT TO KITCHEN
          </span>
        ) : isPendingPay ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-[11px] font-semibold text-amber-700 shrink-0">
            <Clock className="w-3 h-3 animate-spin" />
            VERIFYING PAYMENT
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/40 text-[11px] font-semibold text-rose-700 shrink-0">
            <XCircle className="w-3 h-3" />
            CANCELLED
          </span>
        )}
      </div>

      {/* Operation Stage Video Animation (Placing / Verifying / Preparing / Delivered) */}
      {(() => {
        const videoSpec = OPERATION_VIDEOS[order.status];
        if (!videoSpec) return null;
        return (
          <div
            className={`relative overflow-hidden rounded-xl border ${videoSpec.borderClass} bg-white shadow-inner`}
          >
            <video
              key={`${order.id}-${order.status}`}
              src={videoSpec.src}
              autoPlay
              loop
              muted
              playsInline
              className={`w-full object-cover ${compact ? 'h-32' : 'h-44 sm:h-52'}`}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent pointer-events-none" />
            <div
              className={`absolute bottom-2 left-3 right-3 flex items-center justify-between gap-2 text-[11px] font-bold ${videoSpec.textClass}`}
            >
              <span className="inline-flex items-center gap-1.5 drop-shadow">
                {isDelivered ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                ) : (
                  <ChefHat className="w-3.5 h-3.5" />
                )}
                {videoSpec.caption}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-black/75 border border-white/20 text-[10px] text-white">
                {order.stationCode}
              </span>
            </div>
          </div>
        );
      })()}

      {/* Animated Status Callout */}
      {!isCancelled && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs">
            {isPreparing && (
              <>
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-400" />
                </span>
                <span className="text-amber-800 font-semibold">
                  Kitchen is freshly preparing your food for {order.stationCode}...
                </span>
              </>
            )}
            {isQueued && (
              <>
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-indigo-400" />
                </span>
                <span className="text-indigo-700 font-semibold">
                  Payment confirmed! Queued in the kitchen for {order.stationCode}.
                </span>
              </>
            )}
            {isPendingPay && (
              <span className="text-amber-800">
                Waiting for reception to confirm your {order.paymentMethod.replace('_', ' ')} payment...
              </span>
            )}
            {isDelivered && (
              <span className="text-emerald-700 font-semibold">
                Delivered to {order.stationCode}! Enjoy your meal &amp; gaming session.
              </span>
            )}
          </div>

          {/* Animated Progress Track */}
          <div className="h-2 w-full rounded-full bg-[#F4F7FC] border border-[#DCE5F2] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-700 ${
                isDelivered
                  ? 'bg-emerald-400'
                  : isPreparing
                  ? 'bg-gradient-to-r from-amber-500 via-orange-400 to-yellow-300 animate-pulse'
                  : 'bg-gradient-to-r from-indigo-500 to-sky-400 animate-pulse'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {!compact && (
            <div className="grid grid-cols-4 gap-1 text-[10px] font-semibold text-center pt-0.5">
              {STATUS_STEPS.map((st, idx) => (
                <div
                  key={st.key}
                  className={
                    stepIdx >= idx
                      ? isDelivered
                        ? 'text-emerald-700'
                        : 'text-indigo-700'
                      : 'text-slate-600'
                  }
                >
                  {st.label}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="text-xs text-slate-800">
        {order.items.map((i) => `${i.itemName} ×${i.quantity}`).join(' • ')}
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1.5 border-t border-[#DCE5F2]">
        <span>
          {order.paymentMethod.replace('_', ' ')}
          {order.upiReference ? ` (UTR: ${order.upiReference})` : ''} •{' '}
          {formatArenaDateTime(order.createdAt)}
        </span>
        <span className="font-bold text-emerald-600 text-xs">
          ₹{Number(order.totalAmount).toFixed(2)}
        </span>
      </div>
    </div>
  );
};

/**
 * Floating live tracker shown across pages for signed-in players when an order is
 * verifying, queued, preparing, or newly delivered.
 */
export const LiveCafeOrderBanner: React.FC = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState<SnackOrder[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Record<number, boolean>>({});
  const [seenDelivered, setSeenDelivered] = useState<Record<number, boolean>>({});

  const loadMyOrders = () => {
    if (!user) {
      setOrders([]);
      return;
    }
    api
      .get<SnackOrder[]>('/snacks/orders/my')
      .then((res) => setOrders(res.data ?? []))
      .catch(() => {});
  };

  useArenaEvents(loadMyOrders);

  useEffect(() => {
    loadMyOrders();
  }, [user?.id]);

  // Keep orders that are either active (pending/paid/preparing) OR delivered within the last 30 mins
  const nowMs = getArenaNowMs();
  const trackableOrders = orders.filter((ord) => {
    if (dismissedIds[ord.id]) return false;
    if (ord.status === 'PENDING_PAYMENT' || ord.status === 'PAID' || ord.status === 'PREPARING') {
      return true;
    }
    if (ord.status === 'DELIVERED') {
      const ageMs = nowMs - parseArenaWallTime(ord.createdAt);
      return seenDelivered[ord.id] || ageMs < 30 * 60 * 1000;
    }
    return false;
  });

  // Remember orders observed while active so transitioning to DELIVERED pops cleanly
  useEffect(() => {
    const activeIds = orders
      .filter((o) => o.status === 'PENDING_PAYMENT' || o.status === 'PAID' || o.status === 'PREPARING')
      .map((o) => o.id);
    if (activeIds.length === 0) return;
    setSeenDelivered((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const id of activeIds) {
        if (!next[id]) {
          next[id] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [orders]);

  if (!user || trackableOrders.length === 0) return null;

  const focusOrder = trackableOrders[0];

  return (
    <div className="fixed bottom-4 left-4 z-40 w-[calc(100vw-2rem)] max-w-sm">
      <div className="relative rounded-2xl border border-[#CBD7EA] bg-[#F4F7FC] backdrop-blur-xl shadow-2xl p-3 space-y-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <Link
            to="/snacks"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 hover:text-indigo-700"
          >
            <UtensilsCrossed className="w-3.5 h-3.5 text-amber-600" />
            Live Café Order Status
            {trackableOrders.length > 1 && (
              <span className="px-1.5 py-0.5 rounded-full bg-indigo-600 text-[10px] text-white">
                +{trackableOrders.length - 1} more
              </span>
            )}
          </Link>
          <button
            type="button"
            onClick={() =>
              setDismissedIds((prev) => ({ ...prev, [focusOrder.id]: true }))
            }
            aria-label="Dismiss order tracker"
            className="p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-[#EEF3FB]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <SnackOrderTrackerCard order={focusOrder} compact />
      </div>
    </div>
  );
};
