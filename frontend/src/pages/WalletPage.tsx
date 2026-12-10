import React, { useState, useEffect, useCallback } from 'react';
import {
  PlusCircle,
  ShieldCheck,
  IndianRupee,
  History,
  ArrowDownLeft,
  ArrowUpRight,
  RefreshCw,
  Store,
  AlertCircle,
  Smartphone,
} from 'lucide-react';
import { RupeeWalletIcon } from '../components/RupeeWalletIcon';
import { api } from '../api/axiosClient';
import { formatArenaDateTime } from '../utils/arenaTime';
import { useAuth } from '../context/AuthContext';
import { WalletTransaction, TransactionType } from '../types';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (response: { error?: { description?: string } }) => void) => void;
    };
  }
}

interface RazorpayConfig {
  configured: boolean;
  keyId: string;
}

interface CreateOrderResponse {
  orderId: string;
  amountPaise: number;
  amount: number;
  currency: string;
  keyId: string;
  customerName: string;
  customerEmail: string;
}

const TX_TYPE_META: Record<TransactionType, { label: string; badgeClass: string }> = {
  TOPUP: { label: 'Top-Up', badgeClass: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30' },
  REFUND: { label: 'Refund', badgeClass: 'bg-sky-500/15 text-sky-700 border-sky-500/30' },
  BOOKING_PAYMENT: { label: 'Booking', badgeClass: 'bg-amber-500/15 text-amber-700 border-amber-500/30' },
  MEMBERSHIP_PURCHASE: { label: 'Pass', badgeClass: 'bg-purple-500/15 text-purple-700 border-purple-500/30' },
  SNACK_ORDER: { label: 'Snacks', badgeClass: 'bg-orange-500/15 text-orange-700 border-orange-500/30' },
};

function loadRazorpayCheckoutScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export const WalletPage: React.FC = () => {
  const { user, refreshUser } = useAuth();

  const [amount, setAmount] = useState('500');
  const [razorpayConfig, setRazorpayConfig] = useState<RazorpayConfig | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [txLoading, setTxLoading] = useState(true);

  const fetchTransactions = useCallback(async () => {
    setTxLoading(true);
    try {
      const res = await api.get<WalletTransaction[]>('/wallet/transactions');
      setTransactions(res.data);
    } catch {
      // Keep UI functional even if history fails to load
    } finally {
      setTxLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTransactions();
    api
      .get<RazorpayConfig>('/payments/razorpay/config')
      .then((rRes) => setRazorpayConfig(rRes.data))
      .catch(() => setRazorpayConfig({ configured: false, keyId: '' }));
  }, [fetchTransactions]);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const val = Number(amount);
    if (Number.isNaN(val) || val < 50 || val > 50000) {
      setError('Enter an amount between ₹50 and ₹50,000.');
      return;
    }

    setLoading(true);

    // Razorpay flow
    try {
      const { data: order } = await api.post<CreateOrderResponse>('/payments/razorpay/order', {
        amount: val,
      });

      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || !window.Razorpay) {
        setError('Could not load Razorpay Checkout SDK. Check your internet connection.');
        setLoading(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency,
        name: 'NexusPlay Arena',
        description: 'NexusWallet Play Credits',
        order_id: order.orderId,
        prefill: {
          name: order.customerName,
          email: order.customerEmail,
        },
        theme: { color: '#4f46e5' },
        modal: {
          ondismiss: () => {
            setLoading(false);
          },
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await api.post('/payments/razorpay/verify', {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            await Promise.all([refreshUser(), fetchTransactions()]);
            setMessage(
              `Razorpay payment verified! Added ₹${Number(order.amount).toFixed(2)} to your NexusWallet.`
            );
          } catch (verifyErr: unknown) {
            const msg =
              (verifyErr as { response?: { data?: { message?: string } } })?.response?.data
                ?.message || 'Payment signature verification failed';
            setError(msg);
          } finally {
            setLoading(false);
          }
        },
      });

      rzp.on('payment.failed', (resp) => {
        setError(resp?.error?.description || 'Payment failed or was declined.');
        setLoading(false);
      });

      rzp.open();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not initiate Razorpay order';
      setError(msg);
      setLoading(false);
    }
  };

  const selectedConfigured = razorpayConfig?.configured ?? false;
  const configLoaded = razorpayConfig !== null;

  return (
    <div className="relative min-h-[calc(100vh-4rem)]">

      <div className="relative z-10 max-w-5xl mx-auto px-4 pt-8 sm:pt-10 pb-14">
        <div className="mb-6 rounded-2xl border border-[#DCE5F2] bg-[#F4F7FC] p-5 shadow-xl w-full sm:w-fit">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-1">NexusWallet</h1>
          <p className="text-sm text-slate-700">
            Add verified play credits (INR) via Razorpay or the Arena Reception Desk.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          <div className="space-y-6">
            <div className="rounded-2xl border border-[#DCE5F2] bg-white p-5 sm:p-6 shadow-xl flex items-center justify-between gap-3">
              <div>
                <div className="text-xs uppercase tracking-wider text-slate-500">Available Balance</div>
                <div className="text-3xl sm:text-4xl font-extrabold text-emerald-600 mt-1">
                  ₹{Number(user?.walletBalance ?? 0).toFixed(2)}
                </div>
              </div>
              <div className="p-3.5 sm:p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 shrink-0">
                <RupeeWalletIcon className="w-8 h-8 sm:w-9 sm:h-9 text-emerald-600" />
              </div>
            </div>

            <form
              onSubmit={handleCheckout}
              className="rounded-2xl border border-[#DCE5F2] bg-white p-5 sm:p-6 shadow-xl space-y-5"
            >
              <div>
                <h2 className="font-semibold text-slate-900 mb-3">1. Choose Amount (INR)</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                  {[200, 500, 1000, 2000].map((preset) => (
                    <button
                      type="button"
                      key={preset}
                      onClick={() => setAmount(String(preset))}
                      className={`py-2.5 rounded-xl border text-sm font-semibold transition ${
                        Number(amount) === preset
                          ? 'border-indigo-500 bg-indigo-600/20 text-indigo-700'
                          : 'border-[#CBD7EA] bg-[#EEF3FB] hover:border-slate-500 text-slate-900'
                      }`}
                    >
                      ₹{preset}
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <IndianRupee className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="number"
                    min="50"
                    max="50000"
                    step="1"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Custom amount (₹50 – ₹50,000)"
                    className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] pl-9 pr-3 py-2.5 text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <h2 className="font-semibold text-slate-900 mb-3">2. Payment Gateway</h2>
                <div className="flex flex-col items-start gap-1 p-3.5 rounded-xl border border-indigo-500 bg-indigo-50/70 text-slate-900">
                  <div className="flex items-center justify-between w-full">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                      <Smartphone className="w-4 h-4 text-sky-600" />
                      Razorpay
                    </span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                        razorpayConfig?.configured
                          ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {razorpayConfig?.configured ? 'Ready' : 'Not Active'}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-600">
                    UPI • Cards • NetBanking • Wallets
                  </span>
                </div>
              </div>

              {configLoaded && !selectedConfigured && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 flex gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-amber-950">
                      Online Razorpay Checkout Temporarily Unavailable
                    </div>
                    <p className="mt-0.5 text-amber-800/85">
                      Online Razorpay payments are not active right now. Please pay at the NexusPlay Reception Desk using Cash, Desk UPI QR, or POS Card for instant wallet credit.
                    </p>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3.5 text-xs text-slate-700 flex gap-2.5">
                <Store className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-slate-900">Walk-in Cash / Desk UPI:</strong> Pay at reception
                  and staff will credit your wallet from the Admin Counter Desk.
                </span>
              </div>

              {message && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-sm text-emerald-700">
                  {message}
                </div>
              )}
              {error && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-sm text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || (configLoaded && !selectedConfigured)}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-semibold text-white transition"
              >
                <PlusCircle className="w-4 h-4" />
                {loading
                  ? 'Processing Razorpay...'
                  : `Pay ₹${Number(amount || 0).toFixed(2)} via Razorpay`}
              </button>

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Verified server-side via signed gateway verification &amp; webhooks
              </div>
            </form>
          </div>

          <div className="relative min-h-[320px] rounded-2xl border border-[#DCE5F2] bg-[#F4F7FC] overflow-hidden shadow-2xl">
            <img
              src="/images/wallet-3d.jpg"
              alt="NexusWallet 3D"
              className="absolute inset-0 w-full h-full object-cover"
            />
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-[#DCE5F2] bg-[#F4F7FC] p-6 shadow-2xl">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-600">
                <History className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Recent Transactions</h2>
                <p className="text-xs text-slate-500">
                  Audit ledger of your verified top-ups, bookings, passes, and refunds
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={fetchTransactions}
              disabled={txLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD7EA] bg-white hover:bg-[#EEF3FB] text-xs font-medium text-slate-700 disabled:opacity-50 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${txLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {txLoading && transactions.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">Loading transaction history...</div>
          ) : transactions.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              No wallet transactions recorded yet. Top up credits or book a station to see your ledger.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {transactions.map((tx) => {
                const isCredit = tx.amount >= 0;
                const meta = TX_TYPE_META[tx.type];
                return (
                  <div key={tx.id} className="py-3.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`p-2 rounded-xl border shrink-0 ${
                          isCredit
                            ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600'
                            : 'bg-rose-500/10 border-rose-500/25 text-rose-600'
                        }`}
                      >
                        {isCredit ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-slate-900 truncate">
                            {tx.description}
                          </span>
                          <span
                            className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full border ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {formatArenaDateTime(tx.createdAt)}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-sm font-semibold tabular-nums ${
                          isCredit ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {isCredit ? '+' : '-'}₹{Math.abs(tx.amount).toFixed(2)}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        Bal: ₹{tx.balanceAfter.toFixed(2)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
