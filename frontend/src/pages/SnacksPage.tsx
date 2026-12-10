import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  UtensilsCrossed,
  Coffee,
  Plus,
  Minus,
  ShoppingBag,
  Smartphone,
  Banknote,
  Copy,
  Check,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { RupeeWalletIcon } from '../components/RupeeWalletIcon';
import { api } from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';
import { useArenaEvents } from '../hooks/useArenaEvents';
import { useSiteMediaSlots } from '../hooks/useSiteMediaSlots';
import {
  SnackItem,
  SnackMenuResponse,
  SnackOrder,
  Booking,
  Station,
} from '../types';
import { SnackOrderTrackerCard } from '../components/LiveCafeOrderBanner';
import {
  EditorialSplitCarousel,
  EditorialSplitSlide,
} from '../components/EditorialSplitCarousel';

type CheckoutMode = 'UPI' | 'WALLET' | 'CASH';
type UpiOption = 'UPI_QR' | 'UPI_GPAY' | 'UPI_PHONEPE' | 'UPI_PAYTM';

const UPI_APP_OPTIONS: Array<{ id: UpiOption; label: string; hint: string }> = [
  { id: 'UPI_QR', label: 'Scan Any UPI QR', hint: 'Works with BHIM / Any Bank App' },
  { id: 'UPI_GPAY', label: 'Google Pay (GPay)', hint: 'Instant UPI transfer' },
  { id: 'UPI_PHONEPE', label: 'PhonePe', hint: 'Instant UPI transfer' },
  { id: 'UPI_PAYTM', label: 'Paytm UPI', hint: 'Instant UPI transfer' },
];

export const SnacksPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const { resolveSlot } = useSiteMediaSlots();

  const [menu, setMenu] = useState<SnackItem[]>([]);
  const [upiId, setUpiId] = useState('nexusplay.arena@okaxis');
  const [payeeName, setPayeeName] = useState('NexusPlay Arena');
  const [stations, setStations] = useState<Station[]>([]);
  const [orders, setOrders] = useState<SnackOrder[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'SNACK' | 'DRINK'>('ALL');
  const [cart, setCart] = useState<Record<number, number>>({});
  const [stationCode, setStationCode] = useState('');
  const [checkoutMode, setCheckoutMode] = useState<CheckoutMode>('UPI');
  const [upiApp, setUpiApp] = useState<UpiOption>('UPI_QR');
  const [upiRef, setUpiRef] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [menuRes, stRes] = await Promise.all([
        api.get<SnackMenuResponse>('/snacks'),
        api.get<Station[]>('/stations'),
      ]);
      setMenu(menuRes.data.items);
      if (menuRes.data.upiId) setUpiId(menuRes.data.upiId);
      if (menuRes.data.payeeName) setPayeeName(menuRes.data.payeeName);
      setStations(stRes.data);

      if (user) {
        const [ordersRes, bookingsRes] = await Promise.all([
          api.get<SnackOrder[]>('/snacks/orders/my'),
          api.get<Booking[]>('/bookings/my').catch(() => ({ data: [] as Booking[] })),
        ]);
        setOrders(ordersRes.data);
        setStationCode((current) => {
          if (current) return current;
          const activeBooking = bookingsRes.data.find(
            (booking) => booking.status === 'ACTIVE' || booking.status === 'CONFIRMED'
          );
          return activeBooking?.stationCode ?? 'COUNTER PICKUP';
        });
      } else {
        setOrders([]);
        setStationCode((current) => current || 'COUNTER PICKUP');
      }
    } catch {
      setErrorMsg('Unable to load café menu right now.');
    } finally {
      setLoading(false);
    }
  };

  useArenaEvents(() => loadData(true));

  useEffect(() => {
    loadData();
  }, [user?.id]);

  const setQty = (itemId: number, delta: number) => {
    setSuccessMsg(null);
    setErrorMsg(null);
    setCart((prev) => {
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

  const cartLines = menu
    .filter((item) => (cart[item.id] ?? 0) > 0)
    .map((item) => ({
      item,
      quantity: cart[item.id],
      lineTotal: Number(item.price) * cart[item.id],
    }));

  const totalAmount = cartLines.reduce((sum, l) => sum + l.lineTotal, 0);
  const totalCount = cartLines.reduce((sum, l) => sum + l.quantity, 0);

  const upiPayUri =
    totalAmount > 0 && stationCode
      ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&am=${totalAmount.toFixed(
          2
        )}&cu=INR&tn=${encodeURIComponent(`NexusPlay Snacks (${stationCode})`)}`
      : `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&cu=INR`;

  const copyUpiAddress = async () => {
    try {
      await navigator.clipboard.writeText(upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!user) {
      navigate('/login', {
        state: {
          from: '/snacks',
          reason: 'Sign in to place a snacks or drinks order.',
        },
      });
      return;
    }
    if (cartLines.length === 0) {
      setErrorMsg('Please select quantity for at least one snack or drink.');
      return;
    }
    if (!stationCode) {
      setErrorMsg('Choose Counter Pickup or a station for delivery.');
      return;
    }

    const paymentMethod =
      checkoutMode === 'UPI' ? upiApp : checkoutMode === 'WALLET' ? 'WALLET' : 'CASH';

    setSubmitting(true);
    try {
      const { data } = await api.post<SnackOrder>('/snacks/orders', {
        items: cartLines.map((l) => ({
          snackItemId: l.item.id,
          quantity: l.quantity,
        })),
        stationCode,
        paymentMethod,
        upiReference: checkoutMode === 'UPI' && upiRef.trim() ? upiRef.trim() : null,
      });

      setCart({});
      setUpiRef('');
      if (paymentMethod === 'WALLET') {
        await refreshUser();
      }
      setSuccessMsg(
        `Order ${data.orderCode} placed (${totalCount} item${totalCount > 1 ? 's' : ''} • ₹${Number(
          data.totalAmount
        ).toFixed(2)} via ${data.paymentMethod.replace('_', ' ')}).`
      );
      loadData(true);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not place snack order';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const visibleMenu = filter === 'ALL' ? menu : menu.filter((m) => m.category === filter);

  const scrollToMenu = (nextFilter?: 'ALL' | 'SNACK' | 'DRINK') => {
    if (nextFilter) setFilter(nextFilter);
    document.getElementById('snacks-menu')?.scrollIntoView({ behavior: 'smooth' });
  };

  const priceFor = (itemName: string, fallback: number) => {
    const found = menu.find((m) => m.name.toLowerCase().includes(itemName.toLowerCase()));
    return found ? Number(found.price).toFixed(0) : String(fallback);
  };

  const addComboDeal = () => {
    const targets = ['Chicken Burger', 'French Fries', 'Coke'];
    const matched = targets
      .map((name) => menu.find((m) => m.available && m.name.toLowerCase().includes(name.toLowerCase())))
      .filter((item): item is SnackItem => Boolean(item));

    if (matched.length === 0) {
      scrollToMenu('ALL');
      return;
    }

    setErrorMsg(null);
    setCart((prev) => {
      const next = { ...prev };
      for (const item of matched) {
        next[item.id] = Math.min(20, (next[item.id] ?? 0) + 1);
      }
      return next;
    });
    setSuccessMsg(`Added Combo (${matched.map((m) => m.name).join(' + ')}) to your cart!`);
    document.getElementById('snacks-cart')?.scrollIntoView({ behavior: 'smooth' });
  };

  const snackOfferSlides: EditorialSplitSlide[] = [
    {
      id: 'combo-rush',
      brandBold: 'Combo ',
      brandLight: 'Rush',
      eyebrow: 'Kitchen Special • Hot & Fresh',
      pillLabel: 'Combo Rush Offer',
      line1: 'Fuel late-night rank grinds without leaving your rig.',
      line2:
        'Pair our Crispy Chicken Burger, salted Peri-Peri Fries & Chilled Coke straight from the Chennai arena kitchen — prepared fresh per KOT.',
      chips: [
        { top: 'Chicken Burger', val: `₹${priceFor('Chicken Burger', 100)}` },
        { top: 'French Fries', val: `₹${priceFor('French Fries', 60)}` },
        { top: 'Chilled Coke', val: `₹${priceFor('Coke', 60)}` },
      ],
      ctaLabel: 'Browse Café Menu',
      onCtaClick: () => scrollToMenu('ALL'),
      secondaryNode: (
        <button
          type="button"
          onClick={addComboDeal}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-amber-100 hover:bg-amber-200 border border-amber-300 text-xs font-bold text-amber-900 transition cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Combo (Burger + Fries + Coke)
        </button>
      ),
      titleColor: 'text-amber-700',
      accentHex: '#D97706',
      panelBg: 'linear-gradient(135deg, #F59E0B 0%, #B45309 100%)',
      watermarkTop: 'COMBO',
      watermarkBottom: 'RUSH',
      image: resolveSlot('offer:combo-rush', '/images/snacks/chicken-burger.jpg'),
      imageAlt: 'Crispy Chicken Burger & Arena Café Combo',
    },
    {
      id: 'seat-delivery',
      brandBold: 'Seat ',
      brandLight: 'Delivery',
      eyebrow: '10 AM – 11:30 PM • Direct to Rig',
      pillLabel: 'Direct Seat Delivery',
      line1: 'Hot bites delivered straight to your PC rig, PS5 booth, or VR pod.',
      line2:
        'Pick your station code at checkout, pay via UPI QR, GPay, PhonePe, Paytm, Wallet, or Cash, and track kitchen prep in real time.',
      chips: [
        { top: 'Steamed Momos', val: `₹${priceFor('Momos', 80)}` },
        { top: 'Checkout', val: 'UPI / Wallet' },
        { top: 'Delivery', val: 'To Your Seat' },
      ],
      ctaLabel: 'Order to Your Rig',
      onCtaClick: () => scrollToMenu('SNACK'),
      secondaryNode: (
        <button
          type="button"
          onClick={() => scrollToMenu('DRINK')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
        >
          <Coffee className="w-3.5 h-3.5" />
          Chilled Drinks Only
        </button>
      ),
      titleColor: 'text-teal-700',
      accentHex: '#0F766E',
      panelBg: 'linear-gradient(135deg, #14B8A6 0%, #0F766E 100%)',
      watermarkTop: 'SEAT',
      watermarkBottom: 'FOOD',
      image: resolveSlot('offer:seat-delivery', '/images/snacks/momos.jpg'),
      imageAlt: 'Steamed Momos Seat Delivery',
    },
  ];

  return (
    <div className="min-h-[calc(100vh-4rem)] text-slate-800">
      <div className="max-w-6xl mx-auto px-4 pt-8 sm:pt-10 pb-24 lg:pb-14">
        {/* Café Offers Editorial Split Showcase */}
        <EditorialSplitCarousel slides={snackOfferSlides} className="mb-8" />

        <div
          id="snacks-menu"
          className="rounded-2xl border border-[#DCE5F2] bg-white p-5 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6"
        >
          <div>
            <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-2.5">
              <UtensilsCrossed className="w-7 h-7 text-amber-600" />
              Café Snacks &amp; Drinks
            </h1>
            <p className="text-slate-700 text-sm mt-1">
              Hot bites &amp; chilled drinks delivered straight to your rig — pay with UPI QR, GPay, PhonePe,
              Paytm, Wallet, or Cash.
            </p>
          </div>

          <div className="flex items-center gap-2 bg-[#F4F7FC] p-1 rounded-xl border border-[#DCE5F2] w-fit">
            {(['ALL', 'SNACK', 'DRINK'] as const).map((tabKey) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setFilter(tabKey)}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition ${
                  filter === tabKey ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {tabKey === 'ALL' ? 'All Items' : tabKey === 'SNACK' ? 'Snacks' : 'Drinks'}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-[#DCE5F2] bg-white p-6 text-slate-700">
            Loading café menu...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* Menu Cards */}
            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {visibleMenu.map((item) => {
                const qty = cart[item.id] ?? 0;
                return (
                  <div
                    key={item.id}
                    className={`group overflow-hidden rounded-2xl border bg-white shadow-xl flex flex-col justify-between transition ${
                      qty > 0
                        ? 'border-indigo-500/70 ring-1 ring-indigo-500/40'
                        : 'border-[#DCE5F2] hover:border-[#CBD7EA]'
                    }`}
                  >
                    <div>
                      <div className="relative h-48 w-full overflow-hidden bg-[#F4F7FC]">
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className={`h-full w-full object-cover transition duration-300 ${
                            item.available ? 'group-hover:scale-105' : 'opacity-45 grayscale'
                          }`}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/20 to-transparent" />
                        <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F4F7FC] backdrop-blur border border-[#CBD7EA] text-[11px] font-bold text-amber-700">
                          {item.category === 'DRINK' ? (
                            <Coffee className="w-3.5 h-3.5 text-sky-600" />
                          ) : (
                            <UtensilsCrossed className="w-3.5 h-3.5 text-amber-600" />
                          )}
                          {item.category}
                        </span>
                        {!item.available && (
                          <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-rose-600/95 text-[11px] font-semibold text-white shadow">
                            OUT OF STOCK
                          </span>
                        )}
                        {qty > 0 && (
                          <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-indigo-600 text-xs font-bold text-white shadow">
                            {qty} in cart
                          </span>
                        )}
                      </div>

                      <div className="p-5 pb-3">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-lg font-bold text-slate-900">{item.name}</h3>
                          <span className="text-lg font-extrabold text-emerald-600 shrink-0">
                            ₹{Number(item.price).toFixed(0)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed mt-1.5">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="px-5 pb-5 pt-3 border-t border-[#DCE5F2] flex items-center justify-between gap-3">
                      <div className="text-xs text-slate-500">
                        {qty > 0 ? (
                          <span className="text-indigo-700 font-semibold">
                            Subtotal: ₹{(Number(item.price) * qty).toFixed(0)}
                          </span>
                        ) : (
                          <span>Ready in ~10 mins</span>
                        )}
                      </div>

                      {qty === 0 ? (
                        <button
                          type="button"
                          disabled={!item.available}
                          onClick={() => setQty(item.id, 1)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-[#EEF3FB] disabled:text-slate-500 text-sm font-semibold text-white transition"
                        >
                          <Plus className="w-4 h-4" />
                          Add
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-2 rounded-xl border border-indigo-500/50 bg-[#F4F7FC] px-1.5 py-1">
                          <button
                            type="button"
                            aria-label={`Decrease ${item.name} quantity`}
                            onClick={() => setQty(item.id, -1)}
                            className="p-1.5 rounded-lg bg-[#EEF3FB] hover:bg-indigo-100 text-slate-900 transition"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 text-center text-sm font-bold text-slate-900">{qty}</span>
                          <button
                            type="button"
                            aria-label={`Increase ${item.name} quantity`}
                            onClick={() => setQty(item.id, 1)}
                            className="p-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Order Cart & UPI Checkout */}
            <form
              id="snacks-cart"
              onSubmit={handlePlaceOrder}
              className="rounded-2xl border border-[#DCE5F2] bg-white p-5 space-y-4 lg:sticky lg:top-20"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#DCE5F2]">
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-indigo-600" />
                  Your Order ({totalCount})
                </h2>
                {cartLines.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCart({})}
                    className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear
                  </button>
                )}
              </div>

              {cartLines.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#DCE5F2] bg-[#F4F7FC] p-4 text-center text-xs text-slate-500">
                  Add French Fries, Momos, Chicken Burger, or Coke from the menu cards to start your order.
                </div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {cartLines.map(({ item, quantity, lineTotal }) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 text-xs rounded-xl bg-[#F4F7FC] border border-[#DCE5F2] px-3 py-2"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">
                          {item.name} × {quantity}
                        </div>
                        <div className="text-slate-500">₹{Number(item.price).toFixed(0)} each</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-emerald-600">₹{lineTotal.toFixed(0)}</span>
                        <button
                          type="button"
                          onClick={() => setQty(item.id, -1)}
                          className="p-1 rounded bg-[#EEF3FB] hover:bg-indigo-100 text-slate-800"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setQty(item.id, 1)}
                          className="p-1 rounded bg-[#EEF3FB] hover:bg-indigo-100 text-slate-800"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div>
                <label className="block text-xs text-slate-500 mb-1">Choose Delivery Location</label>
                <select
                  value={stationCode}
                  onChange={(e) => setStationCode(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="" disabled>Select a station or Counter Pickup</option>
                  <option value="COUNTER PICKUP">Counter Pickup</option>
                  {stations.map((s) => (
                    <option key={s.id} value={s.code}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Payment Mode Tabs */}
              <div>
                <label className="block text-xs text-slate-500 mb-1.5">Payment Option</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setCheckoutMode('UPI')}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 px-2 text-xs font-semibold transition ${
                      checkoutMode === 'UPI'
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700'
                        : 'border-[#DCE5F2] bg-[#F4F7FC] text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Smartphone className="w-4 h-4" />
                    UPI Apps / QR
                  </button>
                  <button
                    type="button"
                    onClick={() => setCheckoutMode('WALLET')}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 px-2 text-xs font-semibold transition ${
                      checkoutMode === 'WALLET'
                        ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700'
                        : 'border-[#DCE5F2] bg-[#F4F7FC] text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <RupeeWalletIcon className="w-4 h-4" />
                    Wallet
                  </button>
                  <button
                    type="button"
                    onClick={() => setCheckoutMode('CASH')}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 px-2 text-xs font-semibold transition ${
                      checkoutMode === 'CASH'
                        ? 'border-amber-500 bg-amber-500/15 text-amber-800'
                        : 'border-[#DCE5F2] bg-[#F4F7FC] text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Banknote className="w-4 h-4" />
                    Cash
                  </button>
                </div>
              </div>

              {checkoutMode === 'UPI' && (
                <div className="rounded-xl border border-emerald-500/30 bg-[#F4F7FC] p-3.5 space-y-3">
                  <div>
                    <div className="text-[11px] font-semibold text-emerald-700 mb-1.5">
                      Choose UPI App / Method
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {UPI_APP_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setUpiApp(opt.id)}
                          className={`rounded-lg border px-2.5 py-2 text-left text-[11px] transition ${
                            upiApp === opt.id
                              ? 'border-emerald-400 bg-emerald-500/20 text-slate-900 font-semibold'
                              : 'border-[#DCE5F2] bg-white text-slate-700 hover:border-[#CBD7EA]'
                          }`}
                        >
                          <div>{opt.label}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {totalAmount <= 0 ? (
                    <div className="rounded-xl bg-white border border-[#DCE5F2] p-3 text-center text-xs text-slate-500">
                      Add items to your order to see payment details.
                    </div>
                  ) : !stationCode ? (
                    <div className="rounded-xl bg-white border border-amber-300 p-3 text-center text-xs text-amber-800">
                      Choose a delivery location to generate the payment QR.
                    </div>
                  ) : (
                  <div className="flex flex-col items-center gap-2 rounded-xl bg-white border border-[#DCE5F2] p-3">
                    <div className="rounded-lg bg-white p-2">
                      <QRCodeSVG value={upiPayUri} size={136} level="M" />
                    </div>
                    <div className="text-[11px] text-slate-700 text-center">
                      Scan with <strong>GPay / PhonePe / Paytm</strong> to pay ₹{totalAmount.toFixed(2)}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-mono bg-[#F4F7FC] border border-[#DCE5F2] rounded-lg px-2.5 py-1 text-indigo-700">
                      <span>{upiId}</span>
                      <button
                        type="button"
                        onClick={copyUpiAddress}
                        className="text-slate-500 hover:text-slate-900"
                        title="Copy UPI ID"
                      >
                        {copiedUpi ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <a
                      href={upiPayUri}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Open in Mobile UPI App
                    </a>
                  </div>
                  )}

                  {totalAmount > 0 && stationCode && <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      UPI UTR / Ref Number (optional — helps reception verify fast)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 432198765432"
                      value={upiRef}
                      onChange={(e) => setUpiRef(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD7EA] bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>}
                </div>
              )}

              {checkoutMode === 'WALLET' && (
                <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2.5 text-xs text-indigo-700 flex items-center justify-between">
                  <span>Available NexusWallet:</span>
                  <span className="font-bold text-emerald-700">
                    {user ? `₹${Number(user.walletBalance).toFixed(2)}` : 'Sign in to view'}
                  </span>
                </div>
              )}

              {checkoutMode === 'CASH' && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-800">
                  Pay ₹{totalAmount.toFixed(2)} in cash at the reception counter when your order arrives.
                </div>
              )}

              {submitting && (
                <div className="relative overflow-hidden rounded-xl border border-indigo-400/40 bg-white shadow-inner">
                  <video
                    src="/videos/placing-order.mp4"
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="w-full h-36 object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent pointer-events-none" />
                  <div className="absolute bottom-2 left-3 text-xs font-bold text-white drop-shadow">
                    Placing your order...
                  </div>
                </div>
              )}

              {successMsg && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-700">
                  {successMsg}
                </div>
              )}
              {errorMsg && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-700">
                  {errorMsg}
                </div>
              )}

              <div className="pt-2 border-t border-[#DCE5F2] flex items-center justify-between">
                <span className="text-sm text-slate-700">Total Payable</span>
                <span className="text-2xl font-extrabold text-slate-900">₹{totalAmount.toFixed(2)}</span>
              </div>

              <button
                type="submit"
                disabled={submitting || cartLines.length === 0 || !stationCode}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-sm font-bold text-white transition"
              >
                {submitting
                  ? 'Placing Order...'
                  : !user
                  ? 'Sign In to Order'
                  : checkoutMode === 'UPI'
                  ? `Confirm UPI Order • ₹${totalAmount.toFixed(0)}`
                  : checkoutMode === 'WALLET'
                  ? `Pay from Wallet • ₹${totalAmount.toFixed(0)}`
                  : `Place Cash Order • ₹${totalAmount.toFixed(0)}`}
              </button>
            </form>
          </div>
        )}

        {user && orders.length > 0 && (
          <div className="mt-10 space-y-3">
            <h2 className="text-xl font-bold text-slate-900">Your Café Orders (Live Status)</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {orders.map((ord) => (
                <SnackOrderTrackerCard key={ord.id} order={ord} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Mobile Sticky Cart Summary Bar */}
      {totalCount > 0 && (
        <div className="lg:hidden fixed bottom-3 inset-x-3 z-30">
          <button
            type="button"
            onClick={() =>
              document.getElementById('snacks-cart')?.scrollIntoView({ behavior: 'smooth' })
            }
            className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white shadow-2xl shadow-indigo-600/35 transition cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span className="text-sm font-bold">
                {totalCount} {totalCount === 1 ? 'item' : 'items'} • ₹{totalAmount.toFixed(0)}
              </span>
            </div>
            <span className="text-xs font-extrabold uppercase tracking-wider bg-white/20 px-2.5 py-1 rounded-lg">
              Checkout ↓
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
