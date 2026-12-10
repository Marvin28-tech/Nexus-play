import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Crown, Check } from 'lucide-react';
import { api } from '../api/axiosClient';
import { MembershipPlan, UserMembership } from '../types';
import { useAuth } from '../context/AuthContext';
import { formatArenaDate } from '../utils/arenaTime';

type TierKind = 'silver' | 'gold' | 'diamond';

function getTierKind(planName: string): TierKind {
  const lower = planName.toLowerCase();
  if (lower.includes('silver')) return 'silver';
  if (lower.includes('gold')) return 'gold';
  return 'diamond';
}

function getCharacterImage(planName: string): string {
  const kind = getTierKind(planName);
  if (kind === 'silver') return '/images/passes/silver-char.jpg';
  if (kind === 'gold') return '/images/passes/gold-char.jpg';
  return '/images/passes/diamond-char.jpg';
}

const TierCoinIcon: React.FC<{ planName: string }> = ({ planName }) => {
  const kind = getTierKind(planName);

  const palettes: Record<
    TierKind,
    { outer: [string, string, string]; inner: [string, string]; rim: string; emblem: string; glow: string }
  > = {
    silver: {
      outer: ['#f8fafc', '#94a3b8', '#475569'],
      inner: ['#e2e8f0', '#64748b'],
      rim: '#cbd5e1',
      emblem: '#1e293b',
      glow: 'drop-shadow(0 0 10px rgba(148,163,184,0.45))',
    },
    gold: {
      outer: ['#fef9c3', '#f59e0b', '#b45309'],
      inner: ['#fde047', '#d97706'],
      rim: '#fef08a',
      emblem: '#78350f',
      glow: 'drop-shadow(0 0 12px rgba(245,158,11,0.5))',
    },
    diamond: {
      outer: ['#e0f2fe', '#a855f7', '#4338ca'],
      inner: ['#67e8f9', '#6366f1'],
      rim: '#bae6fd',
      emblem: '#ffffff',
      glow: 'drop-shadow(0 0 12px rgba(103,232,249,0.55))',
    },
  };

  const p = palettes[kind];
  const gradId = `coin-${kind}`;
  const innerId = `coin-inner-${kind}`;

  return (
    <svg
      viewBox="0 0 48 48"
      className="w-11 h-11 shrink-0"
      style={{ filter: p.glow }}
      aria-label={`${planName} coin`}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={p.outer[0]} />
          <stop offset="50%" stopColor={p.outer[1]} />
          <stop offset="100%" stopColor={p.outer[2]} />
        </linearGradient>
        <linearGradient id={innerId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={p.inner[0]} />
          <stop offset="100%" stopColor={p.inner[1]} />
        </linearGradient>
      </defs>

      <circle cx="24" cy="24" r="21" fill={`url(#${gradId})`} stroke={p.rim} strokeWidth="2" />
      <circle
        cx="24"
        cy="24"
        r="15.5"
        fill={`url(#${innerId})`}
        stroke={p.rim}
        strokeWidth="1.2"
        strokeDasharray={kind === 'silver' ? '2 2' : undefined}
      />
      <path
        d="M12 16 A14 14 0 0 1 26 9"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.55"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {kind === 'silver' && (
        <path
          d="M24 14.5 L26.9 20.4 L33.4 21.3 L28.7 25.9 L29.8 32.3 L24 29.2 L18.2 32.3 L19.3 25.9 L14.6 21.3 L21.1 20.4 Z"
          fill={p.emblem}
          fillOpacity="0.85"
        />
      )}
      {kind === 'gold' && (
        <path
          d="M15 29 L16.5 18.5 L21 23 L24 16 L27 23 L31.5 18.5 L33 29 Z M15 31 H33 V33 H15 Z"
          fill={p.emblem}
          fillOpacity="0.88"
        />
      )}
      {kind === 'diamond' && (
        <path d="M18 17 H30 L34 22.5 L24 33 L14 22.5 Z" fill={p.emblem} fillOpacity="0.92" />
      )}
    </svg>
  );
};

export const MembershipsPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [activePass, setActivePass] = useState<UserMembership | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [buyingId, setBuyingId] = useState<number | null>(null);

  const loadData = async () => {
    const plansRes = await api.get<MembershipPlan[]>('/memberships/plans');
    setPlans(plansRes.data);
    if (user) {
      const meRes = await api.get<UserMembership>('/memberships/me');
      setActivePass(meRes.status === 204 ? null : meRes.data);
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  const handleBuy = async (planId: number) => {
    if (!user) {
      const plan = plans.find((p) => p.id === planId);
      navigate('/login', {
        state: {
          from: '/memberships',
          reason: `Sign in or create an account to purchase ${plan?.name ?? 'a NexusPass'}.`,
        },
      });
      return;
    }
    setError(null);
    setMessage(null);
    setBuyingId(planId);
    try {
      const { data } = await api.post<UserMembership>(`/memberships/buy/${planId}`);
      setActivePass(data);
      await refreshUser();
      setMessage(`Activated ${data.planName}! Enjoy your free hours & discounts.`);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not purchase membership';
      setError(msg);
    } finally {
      setBuyingId(null);
    }
  };

  const cardAccent = (planName: string) => {
    const kind = getTierKind(planName);
    if (kind === 'silver') return 'border-[#CBD7EA] hover:border-slate-400/60';
    if (kind === 'gold') return 'border-amber-500/30 hover:border-amber-400/70';
    return 'border-cyan-500/30 hover:border-cyan-400/70';
  };

  const avatarBorder = (planName: string) => {
    const kind = getTierKind(planName);
    if (kind === 'silver') return 'border-slate-400/60';
    if (kind === 'gold') return 'border-amber-400/70';
    return 'border-cyan-400/70';
  };

  return (
    <div className="relative min-h-[calc(100vh-4rem)]">

      <div className="relative z-10 max-w-5xl mx-auto px-4 pt-8 sm:pt-10 pb-14">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-2">
            <Crown className="w-7 h-7 text-amber-600" />
            NexusPass Memberships
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Unlock bundled play hours and instant discounts on every booking.
          </p>
        </div>

        {activePass && (
          <div className="mb-8 rounded-2xl border border-amber-500/30 bg-[#F4F7FC] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
            <div className="flex items-center gap-4">
              <img
                src={getCharacterImage(activePass.planName)}
                alt={activePass.planName}
                className={`w-14 h-14 rounded-xl object-cover border-2 ${avatarBorder(
                  activePass.planName
                )} shrink-0`}
              />
              <TierCoinIcon planName={activePass.planName} />
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-amber-700">
                  Active Membership
                </div>
                <div className="text-xl font-bold text-slate-900 mt-0.5">{activePass.planName}</div>
                <div className="text-xs text-slate-700 mt-1">
                  Valid until {formatArenaDate(activePass.expiryDate)} •{' '}
                  {activePass.discountPercent}% discount active
                </div>
              </div>
            </div>
            <div className="text-left sm:text-right">
              <div className="text-2xl font-bold text-amber-700">
                {(activePass.remainingMinutes / 60).toFixed(1)} hrs
              </div>
              <div className="text-xs text-slate-700">
                ({activePass.remainingMinutes} free mins left)
              </div>
            </div>
          </div>
        )}

        {message && (
          <div className="mb-4 rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-3 text-sm text-emerald-700">
            {message}
          </div>
        )}
        {error && (
          <div className="mb-4 rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {plans.map((plan) => {
            const isCurrentPlan = Boolean(activePass?.active && activePass.planName === plan.name);
            return (
            <div
              key={plan.id}
              className={`relative rounded-2xl border bg-white p-6 flex flex-col justify-between transition shadow-xl ${cardAccent(
                plan.name
              )}`}
            >
              <div className="absolute top-5 right-5">
                <TierCoinIcon planName={plan.name} />
              </div>

              <div>
                <div className="flex items-center gap-3 pr-14">
                  <img
                    src={getCharacterImage(plan.name)}
                    alt={`${plan.name} character`}
                    className={`w-14 h-14 rounded-xl object-cover border-2 ${avatarBorder(
                      plan.name
                    )} bg-[#F4F7FC] shadow-md shrink-0`}
                  />
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold text-slate-900">{plan.name}</h2>
                    {isCurrentPlan && (
                      <span className="inline-flex mt-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                        Current Pass
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 mb-4">
                  <span className="text-3xl font-extrabold text-slate-900">
                    ₹{Number(plan.price).toFixed(2)}
                  </span>
                  <span className="text-xs text-slate-500"> / {plan.durationDays} days</span>
                </div>
                <p className="text-xs text-slate-700 mb-5">{plan.description}</p>

                <ul className="space-y-2 text-sm text-slate-800 mb-6">
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    {plan.freeHours} Free Play Hours
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    {plan.discountPercent}% Off Extra Bookings
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    Valid for PC, PS5 & VR
                  </li>
                </ul>
              </div>

              <button
                onClick={() => handleBuy(plan.id)}
                disabled={buyingId === plan.id || isCurrentPlan}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-semibold text-white transition"
              >
                {buyingId === plan.id
                  ? 'Activating...'
                  : isCurrentPlan
                  ? 'Current Pass'
                  : activePass?.active
                  ? `Switch to ${plan.name}`
                  : 'Buy Pass'}
              </button>
            </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
