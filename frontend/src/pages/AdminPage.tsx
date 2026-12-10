import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Calendar,
  Camera,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Download,
  Eye,
  FileText,
  Flame,
  Image as ImageIcon,
  LayoutDashboard,
  Mail,
  MessageSquare,
  Monitor,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  Trash2,
  User as UserIcon,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { api } from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';
import { AdminMediaLibrary, MediaPickerModal } from '../components/AdminMediaLibrary';
import { AdminCmsManager } from '../components/AdminCmsManager';
import {
  AdminRolesPermissionsPanel,
  AdminSidebarManagerPanel,
  AdminSmtpPanel,
} from '../components/AdminAccessAndSmtp';
import {
  AdminSidebarItem,
  AdminUserSummary,
  Booking,
  BookingStatus,
  MediaLibraryResponse,
  SnackCategory,
  SnackItem,
  SnackMenuResponse,
  SnackOrder,
  SnackOrderStatus,
  Station,
  StationStatus,
  StationType,
  SupportTicket,
  TicketStatus,
} from '../types';
import { useArenaEvents } from '../hooks/useArenaEvents';
import {
  formatArenaDateTime,
  getArenaDateStr,
  getArenaNowMs,
  parseArenaWallTime,
} from '../utils/arenaTime';

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

type AdminTab =
  | 'revenue'
  | 'bookings'
  | 'stations'
  | 'desk'
  | 'snacks'
  | 'media'
  | 'cms'
  | 'support'
  | 'sidebar'
  | 'roles'
  | 'smtp';

const isAdminTab = (t: string | null): t is AdminTab =>
  t === 'revenue' ||
  t === 'bookings' ||
  t === 'stations' ||
  t === 'desk' ||
  t === 'snacks' ||
  t === 'media' ||
  t === 'cms' ||
  t === 'support' ||
  t === 'sidebar' ||
  t === 'roles' ||
  t === 'smtp';

export const AdminPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileAdminMenuOpen, setMobileAdminMenuOpen] = useState(false);
  const [sidebarItems, setSidebarItems] = useState<AdminSidebarItem[]>([]);
  const [tab, setTab] = useState<AdminTab>(() => {
    const t = searchParams.get('tab');
    return isAdminTab(t) ? t : 'bookings';
  });
  const [summary, setSummary] = useState({
    activeBookings: 0,
    totalRevenue: 0,
    activeMembers: 0,
  });
  const [summaryLoaded, setSummaryLoaded] = useState(false);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [stations, setStations] = useState<Station[]>([]);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [ticketStatuses, setTicketStatuses] = useState<Record<number, TicketStatus>>({});
  const [savingTicketId, setSavingTicketId] = useState<number | null>(null);

  // Station creation state
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<StationType>('PC');
  const [specs, setSpecs] = useState('');
  const [hourlyRate, setHourlyRate] = useState('150.00');
  const [maxCapacity, setMaxCapacity] = useState('1');
  const [imageUrl, setImageUrl] = useState('');
  const [stationActionMsg, setStationActionMsg] = useState<string | null>(null);
  const [mediaLibrary, setMediaLibrary] = useState<MediaLibraryResponse>({
    uploaded: [],
    builtIn: [],
  });
  const [mediaPickerTarget, setMediaPickerTarget] = useState<
    | null
    | { kind: 'new-station' }
    | { kind: 'station'; station: Station }
    | { kind: 'snack'; item: SnackItem }
    | { kind: 'new-snack' }
  >(null);

  // Café menu item creation state
  const [newSnackName, setNewSnackName] = useState('');
  const [newSnackCategory, setNewSnackCategory] = useState<SnackCategory>('SNACK');
  const [newSnackPrice, setNewSnackPrice] = useState('90');
  const [newSnackDescription, setNewSnackDescription] = useState('');
  const [newSnackImageUrl, setNewSnackImageUrl] = useState('');
  const [snackMenuMsg, setSnackMenuMsg] = useState<string | null>(null);
  const [snackMenuErr, setSnackMenuErr] = useState<string | null>(null);
  const [savingSnackItem, setSavingSnackItem] = useState(false);

  // Check-in & QR scanner state
  const [checkInCode, setCheckInCode] = useState('');
  const [checkInMsg, setCheckInMsg] = useState<string | null>(null);
  const [checkInErr, setCheckInErr] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Walk-in Quick Book state
  const [walkInStationId, setWalkInStationId] = useState<string>('');
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [walkInDuration, setWalkInDuration] = useState('60');
  const [walkInPlayers, setWalkInPlayers] = useState('1');
  const [walkInPayment, setWalkInPayment] = useState<'CASH' | 'DESK_UPI' | 'DESK_CARD'>('CASH');
  const [walkInBusy, setWalkInBusy] = useState(false);

  // Counter Desk Top-Up state
  const [deskPlayer, setDeskPlayer] = useState('');
  const [deskAmount, setDeskAmount] = useState('500');
  const [deskMethod, setDeskMethod] = useState<'CASH' | 'DESK_UPI' | 'DESK_CARD'>('CASH');
  const [deskRef, setDeskRef] = useState('');
  const [deskIdempotencyKey, setDeskIdempotencyKey] = useState(() => crypto.randomUUID());
  const [deskMsg, setDeskMsg] = useState<string | null>(null);
  const [deskErr, setDeskErr] = useState<string | null>(null);
  const [deskSubmitting, setDeskSubmitting] = useState(false);
  const [playerSearch, setPlayerSearch] = useState('');

  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [reportErr, setReportErr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [snackOrders, setSnackOrders] = useState<SnackOrder[]>([]);
  const [snackItems, setSnackItems] = useState<SnackItem[]>([]);
  const [snackSearch, setSnackSearch] = useState('');
  const [showSnackHistory, setShowSnackHistory] = useState(false);
  const [kitchenMode, setKitchenMode] = useState(false);
  const [bookingFilter, setBookingFilter] = useState<'ALL' | BookingStatus>('ALL');
  const [bookingSearch, setBookingSearch] = useState('');
  const [expandedBookingIds, setExpandedBookingIds] = useState<Record<number, boolean>>({});
  const [revenuePeriod, setRevenuePeriod] = useState<'TODAY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM' | 'ALL'>(() => {
    const p = searchParams.get('period')?.toUpperCase();
    return p === 'TODAY' || p === 'WEEKLY' || p === 'MONTHLY' || p === 'CUSTOM' || p === 'ALL'
      ? p
      : 'ALL';
  });
  const [customFrom, setCustomFrom] = useState(() => getArenaDateStr(-6));
  const [customTo, setCustomTo] = useState(() => getArenaDateStr(0));
  const [durationFilter, setDurationFilter] = useState<'ALL' | number>('ALL');
  const [nowMs, setNowMs] = useState(() => getArenaNowMs());

  useEffect(() => {
    const nextTab = searchParams.get('tab');
    if (isAdminTab(nextTab)) {
      setTab(nextTab);
    }
    const nextPeriod = searchParams.get('period')?.toUpperCase();
    if (
      nextPeriod === 'TODAY' ||
      nextPeriod === 'WEEKLY' ||
      nextPeriod === 'MONTHLY' ||
      nextPeriod === 'CUSTOM' ||
      nextPeriod === 'ALL'
    ) {
      setRevenuePeriod(nextPeriod);
    }
  }, [searchParams]);

  const jumpToAdmin = (
    nextTab: AdminTab,
    sectionId?: string
  ) => {
    setTab(nextTab);
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      p.set('tab', nextTab);
      return p;
    }, { replace: true });
    if (sectionId) {
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  useEffect(() => {
    const id = setInterval(() => setNowMs(getArenaNowMs()), 30_000);
    return () => clearInterval(id);
  }, []);

  const shiftIsoDate = (isoDate: string, deltaDays: number) => {
    const d = new Date(`${isoDate}T12:00:00+05:30`);
    d.setTime(d.getTime() + deltaDays * 86_400_000);
    return d.toISOString().slice(0, 10);
  };

  const resolveDateWindow = (): { start: string | null; end: string | null; label: string } => {
    const todayStr = getArenaDateStr(0);
    if (revenuePeriod === 'TODAY') {
      return { start: todayStr, end: todayStr, label: `Today (${todayStr})` };
    }
    if (revenuePeriod === 'WEEKLY') {
      const d = new Date(`${todayStr}T12:00:00+05:30`);
      const isoDow = (d.getDay() + 6) % 7;
      const start = shiftIsoDate(todayStr, -isoDow);
      const end = shiftIsoDate(todayStr, 6 - isoDow);
      return { start, end, label: `This Week (${start} → ${end})` };
    }
    if (revenuePeriod === 'MONTHLY') {
      const ym = todayStr.slice(0, 7);
      return { start: `${ym}-01`, end: `${ym}-31`, label: `This Month (${ym})` };
    }
    if (revenuePeriod === 'CUSTOM') {
      const a = customFrom || todayStr;
      const b = customTo || todayStr;
      const [start, end] = a <= b ? [a, b] : [b, a];
      return { start, end, label: `Custom (${start} → ${end})` };
    }
    return { start: null, end: null, label: 'All Time' };
  };

  const buildReportParams = () => {
    const params: Record<string, string | number> = { period: revenuePeriod };
    if (revenuePeriod === 'CUSTOM') {
      const [start, end] = customFrom <= customTo ? [customFrom, customTo] : [customTo, customFrom];
      params.from = start;
      params.to = end;
    }
    if (durationFilter !== 'ALL') {
      params.durationMinutes = durationFilter;
    }
    return params;
  };

  const downloadReportFile = async (
    endpoint: string,
    filename: string,
    setBusy: (b: boolean) => void
  ) => {
    setReportErr(null);
    setBusy(true);
    try {
      const res = await api.get<Blob>(endpoint, {
        params: buildReportParams(),
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      setReportErr(
        status === 404 || status === 500
          ? 'Backend needs a restart to enable report downloads (run start-backend-h2.bat).'
          : 'Could not download report file.'
      );
    } finally {
      setBusy(false);
    }
  };

  const reportSlug = `${revenuePeriod.toLowerCase()}${
    durationFilter !== 'ALL' ? `-${durationFilter}m` : ''
  }`;

  const handleDownloadExcel = () =>
    downloadReportFile(
      '/admin/reports/excel',
      `nexusplay-revenue-${reportSlug}-${getArenaDateStr(0)}.xlsx`,
      setExportingExcel
    );

  const handleDownloadPdf = () =>
    downloadReportFile(
      '/admin/reports/pdf',
      `nexusplay-most-played-${reportSlug}-${getArenaDateStr(0)}.pdf`,
      setExportingPdf
    );

  const loadAll = async () => {
    const [sumRes, bookRes, stRes, userRes, ticketRes, snackOrdRes, snackMenuRes, mediaRes, sidebarRes] = await Promise.all([
      api.get('/admin/summary').catch(() => ({ data: { activeBookings: 0, totalRevenue: 0, activeMembers: 0 } })),
      api.get<Booking[]>('/admin/bookings').catch(() => ({ data: [] as Booking[] })),
      api.get<Station[]>('/stations').catch(() => ({ data: [] as Station[] })),
      api.get<AdminUserSummary[]>('/admin/users').catch(() => ({ data: [] as AdminUserSummary[] })),
      api.get<SupportTicket[]>('/admin/support/tickets').catch(() => ({ data: [] as SupportTicket[] })),
      api.get<SnackOrder[]>('/admin/snacks/orders').catch(() => ({ data: [] as SnackOrder[] })),
      api.get<SnackMenuResponse>('/snacks').catch(() => ({ data: { items: [] as SnackItem[] } })),
      api.get<MediaLibraryResponse>('/admin/media').catch(() => ({
        data: { uploaded: [], builtIn: [] } as MediaLibraryResponse,
      })),
      api.get<AdminSidebarItem[]>('/admin/sidebar').catch(() => ({ data: [] as AdminSidebarItem[] })),
    ]);
    setSidebarItems(sidebarRes.data);
    setMediaLibrary(mediaRes.data);
    setSnackOrders(snackOrdRes.data);
    setSnackItems(snackMenuRes.data.items);
    setSummary(sumRes.data);
    setSummaryLoaded(true);
    setBookings(bookRes.data);
    setStations(stRes.data);
    if (!walkInStationId && stRes.data.length > 0) {
      const firstAvail = stRes.data.find((s) => s.status === 'AVAILABLE') ?? stRes.data[0];
      setWalkInStationId(String(firstAvail.id));
    }
    setUsers(userRes.data);
    setTickets(ticketRes.data);
    setReplyDrafts((prev) => {
      const next = { ...prev };
      for (const t of ticketRes.data) {
        if (next[t.id] === undefined) next[t.id] = t.adminReply ?? '';
      }
      return next;
    });
    setTicketStatuses((prev) => {
      const next = { ...prev };
      for (const t of ticketRes.data) {
        if (next[t.id] === undefined) next[t.id] = t.status;
      }
      return next;
    });
  };

  useArenaEvents(() => {
    loadAll();
  });

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    setDeskIdempotencyKey(crypto.randomUUID());
  }, [deskPlayer, deskAmount, deskMethod]);

  const stopScanner = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScannerOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const submitCheckInCode = async (rawCode: string) => {
    setCheckInMsg(null);
    setCheckInErr(null);
    try {
      const { data } = await api.post<Booking>('/admin/bookings/check-in', {
        checkInCode: rawCode,
      });
      setCheckInMsg(
        `Checked in ${data.guestName ? `Walk-In: ${data.guestName}` : data.playerUsername} at ${
          data.stationCode
        } (${data.checkInCode || ''})`
      );
      setCheckInCode('');
      loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Check-in failed';
      setCheckInErr(msg);
    }
  };

  const handleCheckInByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCheckInCode(checkInCode);
  };

  const startQrScanner = async () => {
    setCheckInErr(null);
    if (!window.BarcodeDetector) {
      setCheckInErr(
        'Camera QR decoding is not supported by this browser engine. Paste the scanned code or use Chrome/Edge on HTTPS/localhost.'
      );
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCheckInErr('Camera access is unavailable in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setScannerOpen(true);

      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 50);

      const interval = setInterval(async () => {
        if (!videoRef.current || !streamRef.current) {
          clearInterval(interval);
          return;
        }
        try {
          const codes = await detector.detect(videoRef.current);
          const raw = codes[0]?.rawValue;
          if (raw) {
            clearInterval(interval);
            stopScanner();
            setCheckInCode(raw);
            await submitCheckInCode(raw);
          }
        } catch {
          // continue scanning
        }
      }, 350);
    } catch {
      setCheckInErr('Could not access camera for QR scanning.');
      stopScanner();
    }
  };

  const handleWalkInBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckInMsg(null);
    setCheckInErr(null);
    if (!walkInName.trim() || !walkInStationId) {
      setCheckInErr('Enter a guest name and select an available station.');
      return;
    }
    setWalkInBusy(true);
    try {
      const { data } = await api.post<Booking>('/admin/bookings/walk-in', {
        stationId: Number(walkInStationId),
        guestName: walkInName.trim(),
        guestPhone: walkInPhone || null,
        durationMinutes: Number(walkInDuration),
        playerCount: Number(walkInPlayers),
        paymentSource: walkInPayment,
      });
      setCheckInMsg(
        `Walk-in started: ${data.guestName} on ${data.stationCode} (${data.durationMinutes}m • ₹${Number(
          data.finalPrice
        ).toFixed(2)} via ${data.paymentSource})`
      );
      setWalkInName('');
      setWalkInPhone('');
      loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Walk-in booking failed';
      setCheckInErr(msg);
    } finally {
      setWalkInBusy(false);
    }
  };

  const handleReassignStation = async (bookingId: number, targetStationId: number) => {
    setCheckInMsg(null);
    setCheckInErr(null);
    try {
      const { data } = await api.post<Booking>('/admin/bookings/reassign', {
        bookingId,
        targetStationId,
      });
      setCheckInMsg(`Moved booking #${data.id} to ${data.stationCode}.`);
      loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not switch station';
      setCheckInErr(msg);
    }
  };

  const updateBookingStatus = async (id: number, status: BookingStatus) => {
    await api.patch(`/admin/bookings/${id}/status`, { status });
    loadAll();
  };

  const handleSaveTicket = async (t: SupportTicket) => {
    setSavingTicketId(t.id);
    try {
      await api.patch(`/admin/support/tickets/${t.id}`, {
        status: ticketStatuses[t.id] ?? t.status,
        adminReply: replyDrafts[t.id] ?? '',
      });
      loadAll();
    } finally {
      setSavingTicketId(null);
    }
  };

  const handleCounterTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeskMsg(null);
    setDeskErr(null);
    setDeskSubmitting(true);
    try {
      const { data } = await api.post<{
        username: string;
        added: number;
        walletBalance: number;
        paymentMethod: string;
      }>('/admin/wallet/counter-topup', {
        playerIdentifier: deskPlayer,
        amount: Number(deskAmount),
        paymentMethod: deskMethod,
        paymentReference: deskRef,
        idempotencyKey: deskIdempotencyKey,
      });
      setDeskMsg(
        `Credited ₹${Number(data.added).toFixed(2)} (${data.paymentMethod}) to ${
          data.username
        }. New balance: ₹${Number(data.walletBalance).toFixed(2)}`
      );
      setDeskRef('');
      setDeskIdempotencyKey(crypto.randomUUID());
      loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Counter top-up failed';
      setDeskErr(msg);
    } finally {
      setDeskSubmitting(false);
    }
  };

  const toggleStationStatus = async (s: Station) => {
    setStationActionMsg(null);
    const next: StationStatus = s.status === 'AVAILABLE' ? 'MAINTENANCE' : 'AVAILABLE';
    const { data } = await api.patch<{
      movedCount: number;
      refundedCount: number;
      details: string[];
    }>(`/admin/stations/${s.id}/status`, { status: next });
    if (next === 'MAINTENANCE' && (data.movedCount > 0 || data.refundedCount > 0)) {
      setStationActionMsg(
        `${s.code} set to MAINTENANCE: moved ${data.movedCount} booking(s) to idle rigs, refunded ${data.refundedCount} booking(s).`
      );
    } else {
      setStationActionMsg(`${s.code} status updated to ${next}.`);
    }
    loadAll();
  };

  const createStation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/admin/stations', {
        code,
        name,
        type,
        specs,
        hourlyRate: Number(hourlyRate),
        maxCapacity: Number(maxCapacity),
        imageUrl: imageUrl.trim() || undefined,
      });
      setCode('');
      setName('');
      setSpecs('');
      setMaxCapacity('1');
      setImageUrl('');
      loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not add station';
      setError(msg);
    }
  };

  const updateSnackOrderStatus = async (orderId: number, status: SnackOrderStatus) => {
    if (status === 'CANCELLED') {
      const ok = window.confirm('Cancel this café order? Wallet orders will be automatically refunded.');
      if (!ok) return;
    }
    await api.patch(`/admin/snacks/orders/${orderId}/status`, { status });
    loadAll();
  };

  const toggleSnackAvailability = async (item: SnackItem) => {
    await api.patch(`/admin/snacks/${item.id}/availability`, { available: !item.available });
    loadAll();
  };

  const createSnackItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSnackMenuMsg(null);
    setSnackMenuErr(null);
    setSavingSnackItem(true);
    try {
      await api.post('/admin/snacks', {
        name: newSnackName,
        category: newSnackCategory,
        price: Number(newSnackPrice),
        description: newSnackDescription,
        imageUrl: newSnackImageUrl.trim() || undefined,
      });
      setSnackMenuMsg(`Added "${newSnackName.trim()}" to Café Menu.`);
      setNewSnackName('');
      setNewSnackDescription('');
      setNewSnackImageUrl('');
      setNewSnackPrice('90');
      loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not add café menu item';
      setSnackMenuErr(msg);
    } finally {
      setSavingSnackItem(false);
    }
  };

  const deleteSnackItem = async (item: SnackItem) => {
    if (!window.confirm(`Remove "${item.name}" from Café Menu?`)) return;
    setSnackMenuMsg(null);
    setSnackMenuErr(null);
    try {
      await api.delete(`/admin/snacks/${item.id}`);
      setSnackMenuMsg(`Removed "${item.name}" from Café Menu.`);
      loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not remove café menu item';
      setSnackMenuErr(msg);
    }
  };

  const handleMediaPickerSelect = async (selectedUrl: string) => {
    if (!mediaPickerTarget) return;
    if (mediaPickerTarget.kind === 'new-station') {
      setImageUrl(selectedUrl);
      return;
    }
    if (mediaPickerTarget.kind === 'new-snack') {
      setNewSnackImageUrl(selectedUrl);
      return;
    }
    if (mediaPickerTarget.kind === 'station') {
      await api.patch(`/admin/stations/${mediaPickerTarget.station.id}/media`, {
        imageUrl: selectedUrl,
      });
      setStationActionMsg(`Updated photo for ${mediaPickerTarget.station.code}.`);
      loadAll();
      return;
    }
    if (mediaPickerTarget.kind === 'snack') {
      await api.patch(`/admin/snacks/${mediaPickerTarget.item.id}/media`, {
        imageUrl: selectedUrl,
      });
      loadAll();
    }
  };

  const renderKotCard = (ord: SnackOrder) => {
    const playerInfo = users.find((u) => u.username === ord.username);
    const activeBooking = bookings.find(
      (b) =>
        b.stationCode === ord.stationCode &&
        (b.status === 'ACTIVE' || b.status === 'CONFIRMED')
    );
    const waitMins = Math.max(
      0,
      Math.floor((nowMs - parseArenaWallTime(ord.createdAt)) / 60000)
    );
    const waitBadgeClass =
      waitMins >= 10
        ? 'bg-rose-500/20 border-rose-500/40 text-rose-700'
        : waitMins >= 5
        ? 'bg-amber-500/20 border-amber-500/40 text-amber-700'
        : 'bg-[#EEF3FB] border-[#CBD7EA] text-slate-700';
    const overduePaidOrder = ord.status === 'PAID' && waitMins >= 10;

    return (
      <div
        key={ord.id}
        className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3.5 space-y-2.5 shadow-lg"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2.5 py-0.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-xs font-extrabold text-amber-800">
                {ord.stationCode}
              </span>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white border border-[#CBD7EA] text-indigo-700">
                {ord.orderCode}
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 font-bold text-slate-900">
                <UserIcon className="w-3.5 h-3.5 text-indigo-600" />
                {ord.username}
              </span>
              {playerInfo?.phone && (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-700">
                  <Phone className="w-3 h-3 text-emerald-600" />
                  {playerInfo.phone}
                </span>
              )}
              {activeBooking && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-700">
                  {activeBooking.status === 'ACTIVE' ? 'Playing Now' : 'Booked Booth'}
                </span>
              )}
            </div>
          </div>

          <span
            aria-label={`${waitMins} minutes waiting${overduePaidOrder ? ', overdue' : ''}`}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${waitBadgeClass}`}
          >
            <Clock className="w-3 h-3" />
            {waitMins}m{overduePaidOrder ? ' • OVERDUE' : ''}
          </span>
        </div>

        {overduePaidOrder && (
          <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-[11px] font-semibold text-rose-800">
            Waiting over 10 minutes. Confirm this order is still wanted before starting preparation.
          </div>
        )}

        <ul className="rounded-lg bg-white border border-[#DCE5F2] px-3 py-2 space-y-1 text-xs">
          {ord.items.map((item) => (
            <li key={item.id} className="flex items-center justify-between text-slate-800">
              <span className="font-semibold">{item.itemName}</span>
              <span className="font-extrabold text-amber-700">×{item.quantity}</span>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            {ord.paymentMethod.replace('_', ' ')}
            {ord.upiReference ? ` • UTR: ${ord.upiReference}` : ''}
          </span>
          <span className="font-bold text-emerald-600 text-xs">
            ₹{Number(ord.totalAmount).toFixed(2)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#DCE5F2]">
          {ord.status === 'PENDING_PAYMENT' && (
            <button
              type="button"
              onClick={() => updateSnackOrderStatus(ord.id, 'PAID')}
              className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition"
            >
              Confirm Paid &amp; Send to Kitchen
            </button>
          )}
          {ord.status === 'PAID' && (
            <button
              type="button"
              onClick={() => updateSnackOrderStatus(ord.id, 'PREPARING')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white transition"
            >
              <ChefHat className="w-3.5 h-3.5" />
              {overduePaidOrder ? 'Confirm & Start Preparing' : 'Start Preparing'}
            </button>
          )}
          {ord.status === 'PREPARING' && (
            <button
              type="button"
              onClick={() => updateSnackOrderStatus(ord.id, 'DELIVERED')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white transition"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Mark Delivered ✓
            </button>
          )}
          {ord.status !== 'DELIVERED' && ord.status !== 'CANCELLED' && (
            <button
              type="button"
              onClick={() => updateSnackOrderStatus(ord.id, 'CANCELLED')}
              className="py-1.5 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-600 border border-rose-200 hover:border-rose-600 text-xs font-semibold text-rose-700 hover:text-white transition"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    );
  };

  const openCafeCount = snackOrders.filter(
    (o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED'
  ).length;
  const openTicketCount = tickets.filter((t) => t.status !== 'RESOLVED').length;

  const hasPerm = (permKey: string) =>
    currentUser?.role === 'ADMIN' || (currentUser?.permissions ?? []).includes(permKey);

  const visibleSidebarItems = sidebarItems.filter(
    (item) => item.visible && hasPerm(item.permissionKey)
  );

  useEffect(() => {
    if (visibleSidebarItems.length === 0) return;
    if (!visibleSidebarItems.some((item) => item.tabKey === tab)) {
      const firstKey = visibleSidebarItems[0].tabKey;
      if (isAdminTab(firstKey)) {
        setTab(firstKey);
      }
    }
  }, [sidebarItems, currentUser?.role]);

  const renderSidebarMeta = (tabKey: string) => {
    switch (tabKey) {
      case 'revenue':
        return {
          icon: <Calendar className={`w-4 h-4 ${tab === 'revenue' ? 'text-white' : 'text-emerald-600'}`} />,
          badge: revenuePeriod,
        };
      case 'bookings':
        return { icon: <Ticket className="w-4 h-4" />, badge: String(bookings.length) };
      case 'stations':
        return { icon: <Monitor className="w-4 h-4" />, badge: String(stations.length) };
      case 'desk':
        return { icon: <CreditCard className="w-4 h-4" />, badge: null };
      case 'snacks':
        return { icon: <UtensilsCrossed className="w-4 h-4" />, badge: String(openCafeCount) };
      case 'media':
        return {
          icon: <ImageIcon className="w-4 h-4" />,
          badge: String(mediaLibrary.uploaded.length + mediaLibrary.builtIn.length),
        };
      case 'cms':
        return { icon: <Sparkles className="w-4 h-4" />, badge: null };
      case 'support':
        return { icon: <MessageSquare className="w-4 h-4" />, badge: `${openTicketCount} open` };
      case 'sidebar':
        return { icon: <SlidersHorizontal className="w-4 h-4" />, badge: null };
      case 'roles':
        return { icon: <ShieldCheck className="w-4 h-4" />, badge: null };
      case 'smtp':
        return { icon: <Mail className="w-4 h-4" />, badge: null };
      default:
        return { icon: <LayoutDashboard className="w-4 h-4" />, badge: null };
    }
  };

  return (
    <div className="max-w-[88rem] mx-auto px-4 pt-8 sm:pt-10 pb-20">
      <div
        className={
          tab === 'snacks' && kitchenMode
            ? ''
            : 'flex flex-col md:flex-row gap-6 items-start'
        }
      >
        {!(tab === 'snacks' && kitchenMode) && (
          <aside
            aria-label="Admin Side Menu Bar"
            className="w-full md:w-64 shrink-0 md:static rounded-2xl border border-[#DCE5F2] bg-white backdrop-blur p-4 space-y-3 md:space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#DCE5F2] pb-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700">
                <LayoutDashboard className="w-4 h-4 text-indigo-600" />
                Admin Contents
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-700">
                  Live
                </span>
                <button
                  type="button"
                  onClick={() => setMobileAdminMenuOpen((prev) => !prev)}
                  className="md:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F4F7FC] border border-[#DCE5F2] text-[11px] font-semibold text-slate-700"
                >
                  {mobileAdminMenuOpen ? (
                    <>
                      Hide <ChevronUp className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      Menu ({tab}) <ChevronDown className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>

            <nav
              onClick={() => setMobileAdminMenuOpen(false)}
              className={`${
                mobileAdminMenuOpen ? 'grid' : 'hidden'
              } md:grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-1.5 text-xs`}
            >
              {visibleSidebarItems.map((item) => {
                if (!isAdminTab(item.tabKey)) return null;
                const active = tab === item.tabKey;
                const meta = renderSidebarMeta(item.tabKey);
                return (
                  <React.Fragment key={item.tabKey}>
                    <button
                      type="button"
                      onClick={() => jumpToAdmin(item.tabKey as AdminTab)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-semibold border transition ${
                        active
                          ? 'bg-indigo-600 border-indigo-400 text-white shadow'
                          : 'bg-[#F4F7FC] border-[#DCE5F2] text-slate-700 hover:bg-[#EEF3FB] hover:text-slate-900'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        {meta.icon}
                        {item.label}
                      </span>
                      {meta.badge !== null && (
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full ${
                            active ? 'bg-white/20 text-white' : 'bg-slate-900/15'
                          }`}
                        >
                          {meta.badge}
                        </span>
                      )}
                    </button>

                    {item.tabKey === 'bookings' && (
                      <div className="pl-3 space-y-1 sm:col-span-2 md:col-span-1">
                        <button
                          type="button"
                          onClick={() => jumpToAdmin('bookings', 'admin-checkin')}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] text-slate-500 hover:text-slate-900 hover:bg-[#EEF3FB] transition"
                        >
                          • QR / Pass Code Check-In
                        </button>
                        <button
                          type="button"
                          onClick={() => jumpToAdmin('bookings', 'admin-walkin')}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] text-slate-500 hover:text-slate-900 hover:bg-[#EEF3FB] transition"
                        >
                          • Walk-In Desk Booking
                        </button>
                        <button
                          type="button"
                          onClick={() => jumpToAdmin('bookings', 'admin-bookings-list')}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] text-slate-500 hover:text-slate-900 hover:bg-[#EEF3FB] transition"
                        >
                          • Filters &amp; Refund Details
                        </button>
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          </aside>
        )}

        <div className={tab === 'snacks' && kitchenMode ? 'w-full' : 'flex-1 min-w-0 w-full'}>
          {!(tab === 'snacks' && kitchenMode) && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h1 className="text-3xl font-bold text-slate-900">Admin Console</h1>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadExcel}
                    disabled={exportingExcel}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {exportingExcel
                      ? 'Exporting...'
                      : `Export ${
                          revenuePeriod === 'ALL'
                            ? 'Revenue'
                            : revenuePeriod === 'TODAY'
                            ? 'Today'
                            : revenuePeriod === 'WEEKLY'
                            ? 'Weekly'
                            : revenuePeriod === 'MONTHLY'
                            ? 'Monthly'
                            : 'Custom'
                        }${durationFilter !== 'ALL' ? ` (${durationFilter}m)` : ''} (.xlsx)`}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={exportingPdf}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white transition"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {exportingPdf ? 'Generating...' : 'Export Analytics (.pdf)'}
                  </button>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-white border border-[#DCE5F2] text-indigo-700">
                    Arena Hours: 10:00 AM – 11:30 PM
                  </span>
                </div>
              </div>

          {reportErr && (
            <div className="mb-4 rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 text-xs text-rose-700 flex items-center justify-between gap-2">
              <span>{reportErr}</span>
              <button
                type="button"
                onClick={() => setReportErr(null)}
                className="text-rose-700 hover:underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
            <div className="rounded-2xl border border-[#DCE5F2] bg-white p-5">
              <div className="text-xs text-slate-500">All-Time Net Booking Revenue</div>
              <div className="text-2xl font-bold text-emerald-600 mt-1" aria-live="polite">
                {summaryLoaded ? `₹${Number(summary.totalRevenue).toFixed(2)}` : 'Loading…'}
              </div>
            </div>
            <div className="rounded-2xl border border-[#DCE5F2] bg-white p-5">
              <div className="text-xs text-slate-500">Confirmed / Active Bookings</div>
              <div className="text-2xl font-bold text-indigo-600 mt-1" aria-live="polite">
                {summaryLoaded ? summary.activeBookings : 'Loading…'}
              </div>
            </div>
            <div className="rounded-2xl border border-[#DCE5F2] bg-white p-5">
              <div className="text-xs text-slate-500">Active NexusPass Members</div>
              <div className="text-2xl font-bold text-amber-600 mt-1" aria-live="polite">
                {summaryLoaded ? summary.activeMembers : 'Loading…'}
              </div>
            </div>
          </div>

          {/* Filtered Revenue & Duration Report Panel (Dedicated Revenue Tab) */}
          {tab === 'revenue' && (() => {
            const win = resolveDateWindow();
            const inWindow = (dayStr: string) => {
              if (win.start && dayStr < win.start) return false;
              if (win.end && dayStr > win.end) return false;
              return true;
            };

            const periodBookings = bookings.filter((b) => inWindow(b.startTime.slice(0, 10)));
            const durationScopedBookings =
              durationFilter === 'ALL'
                ? periodBookings
                : periodBookings.filter((b) => b.durationMinutes === durationFilter);

            const netBookingRev = durationScopedBookings.reduce((sum, b) => {
              const net = Math.max(0, Number(b.finalPrice ?? 0) - Number(b.refundedAmount ?? 0));
              return sum + net;
            }, 0);
            const refundedTotal = durationScopedBookings.reduce(
              (sum, b) => sum + Number(b.refundedAmount ?? 0),
              0
            );
            const totalPlayMins = durationScopedBookings
              .filter(
                (b) =>
                  b.status === 'ACTIVE' ||
                  b.status === 'COMPLETED' ||
                  b.status === 'CONFIRMED'
              )
              .reduce((sum, b) => sum + Number(b.durationMinutes ?? 0), 0);

            const cafeRev = snackOrders
              .filter(
                (o) =>
                  inWindow(o.createdAt.slice(0, 10)) &&
                  (o.status === 'PAID' || o.status === 'PREPARING' || o.status === 'DELIVERED')
              )
              .reduce((sum, o) => sum + Number(o.totalAmount ?? 0), 0);

            const durationBuckets = [30, 60, 90, 120, 180].map((mins) => {
              const matching = periodBookings.filter((b) => b.durationMinutes === mins);
              const rev = matching.reduce(
                (sum, b) =>
                  sum + Math.max(0, Number(b.finalPrice ?? 0) - Number(b.refundedAmount ?? 0)),
                0
              );
              return { mins, count: matching.length, rev };
            });

            return (
              <div
                id="admin-revenue-report"
                className="mb-8 rounded-2xl border border-[#DCE5F2] bg-white p-5 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <Calendar className="w-4 h-4 text-indigo-600" />
                      Revenue &amp; Duration Report
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-700">
                        {win.label}
                        {durationFilter !== 'ALL' ? ` • ${durationFilter}m` : ''}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Select Today&apos;s Report, Weekly, Monthly, Custom Duration, or All Time from the dropdown — exports automatically match your active filter.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <label
                      htmlFor="revenue-period-select"
                      className="text-xs font-semibold text-slate-500"
                    >
                      Report Period:
                    </label>
                    <select
                      id="revenue-period-select"
                      aria-label="Report Period"
                      value={revenuePeriod}
                      onChange={(e) =>
                        setRevenuePeriod(
                          e.target.value as 'TODAY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM' | 'ALL'
                        )
                      }
                      className="rounded-xl border border-indigo-500/40 bg-[#F4F7FC] px-3.5 py-2 text-xs font-semibold text-slate-900 shadow focus:border-indigo-400 focus:outline-none cursor-pointer"
                    >
                      <option value="TODAY">Today&apos;s Report</option>
                      <option value="WEEKLY">Weekly Report</option>
                      <option value="MONTHLY">Monthly Report</option>
                      <option value="CUSTOM">Custom Duration</option>
                      <option value="ALL">All Time</option>
                    </select>
                  </div>
                </div>

                {revenuePeriod === 'CUSTOM' && (
                  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3 text-xs">
                    <span className="font-semibold text-slate-700">Custom Date Range:</span>
                    <label className="flex items-center gap-1.5 text-slate-500">
                      From
                      <input
                        type="date"
                        value={customFrom}
                        onChange={(e) => setCustomFrom(e.target.value)}
                        className="rounded-lg border border-[#CBD7EA] bg-[#EEF3FB] px-2.5 py-1 text-xs text-slate-900"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 text-slate-500">
                      To
                      <input
                        type="date"
                        value={customTo}
                        onChange={(e) => setCustomTo(e.target.value)}
                        className="rounded-lg border border-[#CBD7EA] bg-[#EEF3FB] px-2.5 py-1 text-xs text-slate-900"
                      />
                    </label>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500">Slot Duration Filter:</span>
                  {(['ALL', 30, 60, 90, 120, 180] as const).map((dur) => (
                    <button
                      key={dur}
                      type="button"
                      onClick={() => setDurationFilter(dur)}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition ${
                        durationFilter === dur
                          ? 'bg-emerald-600 border-emerald-400 text-white'
                          : 'bg-[#F4F7FC] border-[#DCE5F2] text-slate-700 hover:text-slate-900'
                      }`}
                    >
                      {dur === 'ALL' ? 'All Durations' : `${dur}m`}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3.5">
                    <div className="text-[11px] text-slate-500">Filtered Net Booking Revenue</div>
                    <div className="text-xl font-extrabold text-emerald-600 mt-1">
                      ₹{netBookingRev.toFixed(2)}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {durationScopedBookings.length} booking(s) • {(totalPlayMins / 60).toFixed(1)} play hrs
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3.5">
                    <div className="text-[11px] text-slate-500">Café Snacks Revenue (Period)</div>
                    <div className="text-xl font-extrabold text-amber-700 mt-1">
                      ₹{cafeRev.toFixed(2)}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Paid / Preparing / Delivered orders
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3.5">
                    <div className="text-[11px] text-slate-500">Combined Period Revenue</div>
                    <div className="text-xl font-extrabold text-slate-900 mt-1">
                      ₹{(netBookingRev + cafeRev).toFixed(2)}
                    </div>
                    <div className="text-[11px] text-indigo-700 mt-0.5">
                      Bookings Net + Café Sales
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3.5">
                    <div className="text-[11px] text-slate-500">Refunds Issued (Filtered)</div>
                    <div className="text-xl font-extrabold text-rose-700 mt-1">
                      ₹{refundedTotal.toFixed(2)}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Deducted from gross booking revenue
                    </div>
                  </div>
                </div>

                {/* Duration Revenue Breakdown */}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Revenue by Slot Duration ({win.label})
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {durationBuckets.map((db) => (
                      <button
                        key={db.mins}
                        type="button"
                        onClick={() =>
                          setDurationFilter((prev) => (prev === db.mins ? 'ALL' : db.mins))
                        }
                        className={`rounded-xl border p-3 text-left transition ${
                          durationFilter === db.mins
                            ? 'border-emerald-400 bg-emerald-50'
                            : 'border-[#DCE5F2] bg-[#F4F7FC] hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-900">{db.mins} mins</span>
                          <span className="text-[11px] text-slate-500">{db.count}x</span>
                        </div>
                        <div className="mt-1 text-sm font-extrabold text-emerald-600">
                          ₹{db.rev.toFixed(0)}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}
        </>
      )}

      {tab === 'bookings' && (
        <div className="space-y-4">
          <form
            id="admin-checkin"
            onSubmit={handleCheckInByCode}
            className="rounded-2xl border border-[#DCE5F2] bg-white p-4 flex flex-col sm:flex-row sm:items-center gap-3"
          >
            <div className="text-sm font-semibold text-slate-900 shrink-0">
              Quick Check-In by Pass Code:
            </div>
            <input
              type="text"
              placeholder="Enter or scan QR (e.g. NX-7K4M9P)"
              value={checkInCode}
              onChange={(e) => setCheckInCode(e.target.value.toUpperCase())}
              required
              className="flex-1 rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={scannerOpen ? stopScanner : startQrScanner}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] hover:bg-indigo-100 text-sm font-semibold text-indigo-700 transition"
            >
              <Camera className="w-4 h-4" />
              {scannerOpen ? 'Stop Cam' : 'Scan QR'}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white transition"
            >
              Check-In Player
            </button>
          </form>

          {scannerOpen && (
            <div className="rounded-2xl border border-indigo-500/40 bg-white p-4 flex flex-col items-center gap-2">
              <div className="flex items-center justify-between w-full text-xs text-slate-700">
                <span>Point camera at player&apos;s QR Pass</span>
                <button
                  type="button"
                  onClick={stopScanner}
                  className="p-1 rounded bg-[#EEF3FB] hover:bg-indigo-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <video
                ref={videoRef}
                muted
                playsInline
                className="w-full max-w-sm rounded-xl border border-[#CBD7EA] bg-black"
              />
            </div>
          )}

          {/* Walk-In Quick Book */}
          <form
            id="admin-walkin"
            onSubmit={handleWalkInBook}
            className="rounded-2xl border border-[#DCE5F2] bg-white p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-slate-900">
                Walk-In Desk Booking (Instant Start Now)
              </div>
              <span className="text-[11px] text-slate-500">
                {(() => {
                  const st = stations.find((s) => String(s.id) === walkInStationId);
                  if (!st) return 'Starts automatically at current arena time';
                  const mins = Number(walkInDuration || 60);
                  const mult = mins === 30 ? 0.8 : 1.0 + ((mins - 60) / 30) * 0.4;
                  const est = Number(st.hourlyRate) * mult * Number(walkInPlayers || 1);
                  return (
                    <>
                      Starts now • Estimated fee:{' '}
                      <strong className="text-emerald-700 font-bold">₹{est.toFixed(2)}</strong>
                    </>
                  );
                })()}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Guest Name (required)</label>
                <input
                  type="text"
                  placeholder="Guest Name"
                  value={walkInName}
                  onChange={(e) => setWalkInName(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Phone (optional)</label>
                <input
                  type="tel"
                  placeholder="Phone (optional)"
                  value={walkInPhone}
                  onChange={(e) => setWalkInPhone(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Station / Rig</label>
                <select
                  value={walkInStationId}
                  onChange={(e) => setWalkInStationId(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-xs text-slate-900"
                >
                  {stations
                    .filter((s) => s.status === 'AVAILABLE')
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Duration</label>
                <select
                  value={walkInDuration}
                  onChange={(e) => setWalkInDuration(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-xs text-slate-900"
                >
                  <option value="30">30 mins</option>
                  <option value="60">60 mins</option>
                  <option value="90">90 mins</option>
                  <option value="120">120 mins</option>
                  <option value="180">180 mins</option>
                </select>
              </div>
              <div className="flex gap-2">
                <div className="w-16">
                  <label className="block text-[11px] text-slate-500 mb-1">Players</label>
                  <input
                    type="number"
                    min="1"
                    max="4"
                    value={walkInPlayers}
                    onChange={(e) => setWalkInPlayers(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-2 py-2 text-xs text-slate-900"
                    title="Player count"
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-[11px] text-slate-500 mb-1">Payment</label>
                  <select
                    value={walkInPayment}
                    onChange={(e) =>
                      setWalkInPayment(e.target.value as 'CASH' | 'DESK_UPI' | 'DESK_CARD')
                    }
                    className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-2 py-2 text-xs text-slate-900"
                  >
                    <option value="CASH">Cash</option>
                    <option value="DESK_UPI">Desk UPI</option>
                    <option value="DESK_CARD">POS Card</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={walkInBusy || !walkInStationId || !walkInName.trim()}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-3 py-2 text-xs font-semibold text-white transition h-[34px]"
              >
                {walkInBusy ? 'Starting...' : 'Start Walk-In'}
              </button>
            </div>
          </form>

          {checkInMsg && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-2.5 text-sm text-emerald-700">
              {checkInMsg}
            </div>
          )}
          {checkInErr && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-sm text-rose-700">
              {checkInErr}
            </div>
          )}

          {/* Search & Status Filters for Bookings */}
          <div
            id="admin-bookings-list"
            className="rounded-2xl border border-[#DCE5F2] bg-white p-4 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="flex items-center gap-2 flex-1 rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2">
                <Search className="w-4 h-4 text-indigo-600 shrink-0" />
                <input
                  type="text"
                  value={bookingSearch}
                  onChange={(e) => setBookingSearch(e.target.value)}
                  placeholder="Search by pass code (NX-...), player name, or station..."
                  className="w-full bg-transparent text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                {bookingSearch && (
                  <button
                    type="button"
                    onClick={() => setBookingSearch('')}
                    className="text-xs text-slate-500 hover:text-slate-900"
                  >
                    Clear
                  </button>
                )}
              </div>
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
                      onClick={() => setBookingFilter(st)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                        bookingFilter === st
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

          {(() => {
            const term = bookingSearch.trim().toLowerCase();
            const filtered = bookings.filter((b) => {
              if (bookingFilter !== 'ALL' && b.status !== bookingFilter) return false;
              if (!term) return true;
              const passCode = b.checkInCode || `NX-${String(b.id).padStart(4, '0')}`;
              const haystack = `${passCode} ${b.playerUsername} ${b.guestName ?? ''} ${
                b.stationCode
              } ${b.stationName}`.toLowerCase();
              return haystack.includes(term);
            });

            if (filtered.length === 0) {
              return (
                <div className="rounded-2xl border border-[#DCE5F2] bg-white p-8 text-center text-sm text-slate-500">
                  No bookings match the selected filter or search.
                </div>
              );
            }

            return filtered.map((b) => {
              const passCode = b.checkInCode || `NX-${String(b.id).padStart(4, '0')}`;
              const isExpanded = Boolean(expandedBookingIds[b.id]);
              const finalAmt = Number(b.finalPrice ?? 0);
              const refundedAmt = Number(b.refundedAmount ?? 0);
              const refundPct =
                finalAmt > 0 && refundedAmt > 0
                  ? Math.round((refundedAmt / finalAmt) * 100)
                  : 0;
              const netRetained = Math.max(0, finalAmt - refundedAmt);

              return (
                <div
                  key={b.id}
                  className="rounded-xl border border-[#DCE5F2] bg-white p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-slate-900 flex items-center gap-2 flex-wrap">
                        <span>
                          {b.stationCode} •{' '}
                          {b.guestName ? `Walk-In: ${b.guestName}` : b.playerUsername}
                        </span>
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#F4F7FC] border border-[#CBD7EA] text-indigo-700">
                          {passCode}
                        </span>
                        {b.paymentSource && b.paymentSource !== 'WALLET' && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-700">
                            {b.paymentSource}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {formatArenaDateTime(b.startTime)} ({b.durationMinutes}m •{' '}
                        {b.playerCount ?? 1}p) — ₹{finalAmt.toFixed(2)}
                        {b.status === 'CANCELLED' && refundedAmt > 0
                          ? ` (Refunded ₹${refundedAmt.toFixed(2)})`
                          : ''}{' '}
                        • Status:{' '}
                        <span
                          className={`font-medium ${
                            b.status === 'NO_SHOW'
                              ? 'text-orange-300'
                              : b.status === 'CANCELLED'
                              ? 'text-rose-700'
                              : b.status === 'ACTIVE'
                              ? 'text-emerald-700'
                              : b.status === 'COMPLETED'
                              ? 'text-sky-700'
                              : 'text-indigo-700'
                          }`}
                        >
                          {b.status === 'NO_SHOW' ? 'NO-SHOW' : b.status}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedBookingIds((prev) => ({
                            ...prev,
                            [b.id]: !prev[b.id],
                          }))
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition ${
                          isExpanded
                            ? 'bg-indigo-600 border-indigo-500 text-white'
                            : 'bg-[#EEF3FB] hover:bg-indigo-100 border-[#CBD7EA] text-slate-800'
                        }`}
                      >
                        <Eye className={`w-3.5 h-3.5 ${isExpanded ? 'text-white' : 'text-indigo-600'}`} />
                        {isExpanded ? 'Hide Details' : 'Show Details'}
                      </button>

                      {(b.status === 'CONFIRMED' || b.status === 'ACTIVE') && (
                        <select
                          aria-label="Switch station"
                          value={b.stationId}
                          onChange={(e) => handleReassignStation(b.id, Number(e.target.value))}
                          className="rounded-lg border border-[#CBD7EA] bg-[#EEF3FB] px-2 py-1.5 text-xs text-slate-800"
                          title="Move booking to another available station"
                        >
                          {stations
                            .filter((s) => s.status === 'AVAILABLE' || s.id === b.stationId)
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.id === b.stationId ? `Rig: ${s.code}` : `Move → ${s.code}`}
                              </option>
                            ))}
                        </select>
                      )}
                      {b.status === 'CONFIRMED' && (
                        <button
                          onClick={() => updateBookingStatus(b.id, 'ACTIVE')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                        >
                          Check-In
                        </button>
                      )}
                      {b.status === 'ACTIVE' && (
                        <button
                          onClick={() => updateBookingStatus(b.id, 'COMPLETED')}
                          className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white"
                        >
                          Complete
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pt-3 border-t border-[#DCE5F2] grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      <div className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3 space-y-1">
                        <div className="font-bold text-slate-800 mb-1">Player &amp; Slot</div>
                        <div className="flex justify-between text-slate-500">
                          <span>Booking ID</span>
                          <span className="text-slate-900 font-mono">#{b.id}</span>
                        </div>
                        <div className="flex justify-between text-slate-500">
                          <span>Player</span>
                          <span className="text-slate-900">{b.guestName || b.playerUsername}</span>
                        </div>
                        {(b.guestPhone || b.playerPhone) && (
                          <div className="flex justify-between text-slate-500">
                            <span>Phone</span>
                            <span className="text-emerald-700">
                              {b.guestPhone || b.playerPhone}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between text-slate-500">
                          <span>Start</span>
                          <span className="text-slate-900">{formatArenaDateTime(b.startTime)}</span>
                        </div>
                        <div className="flex justify-between text-slate-500">
                          <span>End</span>
                          <span className="text-slate-900">{formatArenaDateTime(b.endTime)}</span>
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3 space-y-1">
                        <div className="font-bold text-slate-800 mb-1">Billing Summary</div>
                        <div className="flex justify-between text-slate-500">
                          <span>Base Rate</span>
                          <span className="text-slate-900">₹{Number(b.basePrice).toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between text-slate-500">
                          <span>Discount / Pass Mins</span>
                          <span className="text-indigo-700">
                            -₹{Number(b.discountApplied).toFixed(2)}
                            {b.usedFreeMinutes > 0 ? ` (${b.usedFreeMinutes}m)` : ''}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-500">
                          <span>Payment Source</span>
                          <span className="text-slate-900">{b.paymentSource || 'WALLET'}</span>
                        </div>
                        <div className="flex justify-between font-bold text-slate-800 pt-1 border-t border-[#DCE5F2]">
                          <span>Final Charged</span>
                          <span className="text-emerald-600">₹{finalAmt.toFixed(2)}</span>
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3 space-y-1">
                        <div className="font-bold text-slate-800 mb-1">Refund Details</div>
                        {b.status === 'CANCELLED' ? (
                          <>
                            <div className="flex justify-between text-slate-500">
                              <span>Refund Status</span>
                              <span className="text-emerald-700 font-semibold">
                                {refundedAmt > 0 ? `Refunded (${refundPct}%)` : 'No Refund (0%)'}
                              </span>
                            </div>
                            <div className="flex justify-between text-slate-500">
                              <span>Refunded Amount</span>
                              <span className="text-emerald-600 font-bold">
                                ₹{refundedAmt.toFixed(2)}
                              </span>
                            </div>
                            <div className="flex justify-between text-slate-500">
                              <span>Net Retained</span>
                              <span className="text-slate-900">₹{netRetained.toFixed(2)}</span>
                            </div>
                            {b.usedFreeMinutes > 0 && (
                              <div className="text-[11px] text-indigo-700 pt-1">
                                Unused NexusPass minutes restored proportionally if eligible.
                              </div>
                            )}
                          </>
                        ) : b.status === 'NO_SHOW' ? (
                          <div className="text-orange-300">
                            NO-SHOW — Unclaimed past 15m grace window. 0% refund (₹0.00 refunded).
                          </div>
                        ) : (
                          <div className="text-slate-500">
                            No cancellation refund issued (Status: {b.status}). Policy: ≥60m = 100%,
                            15–59m = 50%, &lt;15m = 0%.
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            });
          })()}
        </div>
      )}

      {tab === 'stations' && (
        <div className="space-y-4">
          {stationActionMsg && (
            <div className="rounded-xl bg-indigo-500/15 border border-indigo-500/30 px-4 py-2.5 text-sm text-indigo-700">
              {stationActionMsg}
            </div>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={createStation}
              className="rounded-2xl border border-[#DCE5F2] bg-white p-5 space-y-3 h-fit"
            >
              <h2 className="font-semibold text-slate-900">Add New Station</h2>
              <input
                placeholder="Code (e.g. PC-05)"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
              <input
                placeholder="Name (e.g. Esports Rig 5)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
              <select
                value={type}
                onChange={(e) => {
                  const nextType = e.target.value as StationType;
                  setType(nextType);
                  setMaxCapacity(nextType === 'PS5' ? '4' : nextType === 'VR' ? '2' : '1');
                }}
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              >
                <option value="PC">PC</option>
                <option value="PS5">PS5</option>
                <option value="VR">VR</option>
              </select>
              <input
                placeholder="Hardware specs"
                value={specs}
                onChange={(e) => setSpecs(e.target.value)}
                required
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Hourly Rate (₹)
                  </label>
                  <input
                    type="number"
                    step="0.50"
                    min="1"
                    value={hourlyRate}
                    onChange={(e) => setHourlyRate(e.target.value)}
                    required
                    placeholder="150.00"
                    className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Max Players
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="6"
                    value={maxCapacity}
                    onChange={(e) => setMaxCapacity(e.target.value)}
                    required
                    placeholder="1"
                    className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-600">
                  Station Photo (optional — defaults by zone)
                </label>
                <div className="flex items-center gap-2">
                  <img
                    src={
                      imageUrl ||
                      (type === 'PC'
                        ? '/images/stations/pc-01.jpg'
                        : type === 'PS5'
                        ? '/images/stations/ps5-01.jpg'
                        : '/images/stations/vr-01.jpg')
                    }
                    alt="Station preview"
                    className="w-12 h-9 rounded-lg object-cover border border-[#CBD7EA] shrink-0"
                  />
                  <button
                    type="button"
                    onClick={() => setMediaPickerTarget({ kind: 'new-station' })}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] hover:bg-indigo-50 text-xs font-semibold text-indigo-700 transition"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    {imageUrl ? 'Change Photo' : 'Pick from Media Library'}
                  </button>
                </div>
              </div>
              {error && <div className="text-xs text-rose-600">{error}</div>}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white"
              >
                Add Station
              </button>
            </form>

            <div className="lg:col-span-2 space-y-3">
              {stations.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl border border-[#DCE5F2] bg-white p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={
                        s.imageUrl ||
                        (s.type === 'PC'
                          ? '/images/stations/pc-01.jpg'
                          : s.type === 'PS5'
                          ? '/images/stations/ps5-01.jpg'
                          : '/images/stations/vr-01.jpg')
                      }
                      alt={s.name}
                      className="w-16 h-11 rounded-lg object-cover border border-[#DCE5F2] bg-[#F4F7FC] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900 break-words">
                        {s.code} — {s.name} ({s.type})
                      </div>
                      <div className="text-xs text-slate-500 break-words">
                        {s.specs} • ₹{Number(s.hourlyRate).toFixed(2)}/hr • Max {s.maxCapacity ?? 1}{' '}
                        {(s.maxCapacity ?? 1) === 1 ? 'player' : 'players'}
                      </div>
                    </div>
                  </div>
                  <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0">
                    <button
                      type="button"
                      onClick={() => setMediaPickerTarget({ kind: 'station', station: s })}
                      title="Change station image from Media Library"
                      className="inline-flex min-w-0 flex-1 items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EEF3FB] hover:bg-indigo-100 border border-[#CBD7EA] text-xs font-semibold text-indigo-700 transition sm:flex-none"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      Photo
                    </button>
                    <button
                      onClick={() => toggleStationStatus(s)}
                      aria-label={`Set ${s.code} ${s.status === 'AVAILABLE' ? 'to maintenance' : 'available'}`}
                      className={`min-w-0 flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold sm:flex-none ${
                        s.status === 'AVAILABLE'
                          ? 'bg-emerald-500/15 text-emerald-700 border border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-700 border border-amber-500/30'
                      }`}
                    >
                      {s.status === 'AVAILABLE' ? 'Set Maintenance' : 'Set Available'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'desk' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleCounterTopUp}
            className="rounded-2xl border border-[#DCE5F2] bg-white p-6 space-y-4 h-fit"
          >
            <div>
              <h2 className="text-lg font-bold text-slate-900">Reception Cash / Desk UPI Top-Up</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Verify walk-in Cash, Desk UPI QR, or POS card receipt and credit the player&apos;s wallet.
              </p>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Player Username or Email</label>
              <input
                list="nexusplay-users"
                placeholder="e.g. pro_player or player@nexusplay.gg"
                value={deskPlayer}
                onChange={(e) => setDeskPlayer(e.target.value)}
                required
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
              <datalist id="nexusplay-users">
                {users.map((u) => (
                  <option key={u.id} value={u.email}>
                    {u.username} (₹{Number(u.walletBalance).toFixed(2)})
                  </option>
                ))}
              </datalist>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Amount (₹50 – ₹50,000)</label>
                <input
                  type="number"
                  min="50"
                  max="50000"
                  step="1"
                  value={deskAmount}
                  onChange={(e) => setDeskAmount(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Method Collected</label>
                <select
                  value={deskMethod}
                  onChange={(e) => setDeskMethod(e.target.value as 'CASH' | 'DESK_UPI' | 'DESK_CARD')}
                  className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="CASH">Cash at Counter</option>
                  <option value="DESK_UPI">Desk UPI QR</option>
                  <option value="DESK_CARD">Counter POS Card</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">
                Receipt / UPI UTR Reference (optional)
              </label>
              <input
                type="text"
                placeholder="e.g. UTR41289021 or BILL-104"
                value={deskRef}
                onChange={(e) => setDeskRef(e.target.value)}
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {deskMsg && (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-sm text-emerald-700">
                {deskMsg}
              </div>
            )}
            {deskErr && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-sm text-rose-700">
                {deskErr}
              </div>
            )}

            <button
              type="submit"
              disabled={deskSubmitting}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-sm font-semibold text-white transition"
            >
              {deskSubmitting
                ? 'Crediting Wallet...'
                : `Verify & Credit ₹${Number(deskAmount || 0).toFixed(2)}`}
            </button>
          </form>

          <div className="rounded-2xl border border-[#DCE5F2] bg-white p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900">
                Registered Players ({users.length})
              </h3>
              <input
                type="text"
                value={playerSearch}
                onChange={(e) => setPlayerSearch(e.target.value)}
                placeholder="Filter by name, email, phone..."
                className="w-full sm:w-56 rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {users
                .filter((u) => {
                  const q = playerSearch.trim().toLowerCase();
                  if (!q) return true;
                  return `${u.username} ${u.email} ${u.phone ?? ''}`.toLowerCase().includes(q);
                })
                .map((u) => (
                <button
                  type="button"
                  key={u.id}
                  onClick={() => setDeskPlayer(u.email)}
                  className="w-full text-left rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] hover:border-indigo-500/50 px-3.5 py-2.5 flex items-center justify-between transition"
                >
                  <div>
                    <div className="text-sm font-medium text-slate-900">
                      {u.username}{' '}
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#EEF3FB] text-slate-700">
                        {u.role}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">
                      {u.email}
                      {u.phone ? ` • ${u.phone}` : ''}
                    </div>
                  </div>
                  <div className="text-sm font-bold text-emerald-600">
                    ₹{Number(u.walletBalance).toFixed(2)}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'support' && (
        <div className="space-y-4">
          {tickets.length === 0 ? (
            <div className="rounded-2xl border border-[#DCE5F2] bg-white p-8 text-center text-sm text-slate-500">
              No support tickets submitted yet.
            </div>
          ) : (
            tickets.map((t) => (
              <div
                key={t.id}
                className="rounded-2xl border border-[#DCE5F2] bg-white p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#F4F7FC] border border-[#CBD7EA] text-indigo-700">
                      {t.ticketCode}
                    </span>
                    <span className="font-semibold text-slate-900">{t.topic}</span>
                    <span className="text-xs text-slate-500">
                      • {t.name} ({t.email})
                    </span>
                  </div>
                  <span className="text-xs text-slate-500">
                    {formatArenaDateTime(t.createdAt)}
                  </span>
                </div>

                <p className="text-sm text-slate-700 bg-[#F4F7FC] border border-[#DCE5F2] rounded-xl p-3">
                  {t.message}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-start">
                  <select
                    value={ticketStatuses[t.id] ?? t.status}
                    onChange={(e) =>
                      setTicketStatuses((prev) => ({
                        ...prev,
                        [t.id]: e.target.value as TicketStatus,
                      }))
                    }
                    className="rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-xs font-semibold text-slate-900"
                  >
                    <option value="OPEN">OPEN</option>
                    <option value="IN_PROGRESS">IN PROGRESS</option>
                    <option value="RESOLVED">RESOLVED</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Write staff response for player..."
                    value={replyDrafts[t.id] ?? ''}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                    }
                    className="md:col-span-2 rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    disabled={savingTicketId === t.id}
                    onClick={() => handleSaveTicket(t)}
                    className="py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white transition"
                  >
                    {savingTicketId === t.id ? 'Saving...' : 'Update Ticket'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'snacks' && (() => {
        const term = snackSearch.trim().toLowerCase();
        const filteredOrders = term
          ? snackOrders.filter((o) =>
              `${o.username} ${o.stationCode} ${o.orderCode} ${o.items
                .map((i) => i.itemName)
                .join(' ')}`
                .toLowerCase()
                .includes(term)
            )
          : snackOrders;

        const sortOldestFirst = (a: SnackOrder, b: SnackOrder) =>
          parseArenaWallTime(a.createdAt) - parseArenaWallTime(b.createdAt);

        const verifyQueue = filteredOrders
          .filter((o) => o.status === 'PENDING_PAYMENT')
          .sort(sortOldestFirst);
        const kitchenQueue = filteredOrders
          .filter((o) => o.status === 'PAID')
          .sort(sortOldestFirst);
        const cookingQueue = filteredOrders
          .filter((o) => o.status === 'PREPARING')
          .sort(sortOldestFirst);
        const historyQueue = filteredOrders.filter(
          (o) => o.status === 'DELIVERED' || o.status === 'CANCELLED'
        );

        const batchTotals = [...kitchenQueue, ...cookingQueue].reduce<Record<string, number>>(
          (acc, ord) => {
            for (const item of ord.items) {
              acc[item.itemName] = (acc[item.itemName] ?? 0) + item.quantity;
            }
            return acc;
          },
          {}
        );

        return (
          <div className="space-y-5">
            {/* Top Controls: Search Player/Booth + Kitchen Mode */}
            <div
              className={`rounded-2xl border border-[#DCE5F2] bg-white p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                kitchenMode ? 'sticky top-16 z-30 shadow-lg' : ''
              }`}
            >
              <div className="flex items-center gap-2.5 flex-1">
                <Search className="w-4 h-4 text-indigo-600 shrink-0" />
                <input
                  type="text"
                  value={snackSearch}
                  onChange={(e) => setSnackSearch(e.target.value)}
                  placeholder="Filter orders by player name, booth (PC-02), or order code..."
                  className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
                {snackSearch && (
                  <button
                    type="button"
                    onClick={() => setSnackSearch('')}
                    className="px-2.5 py-1.5 rounded-lg bg-[#EEF3FB] text-xs text-slate-700 hover:text-slate-900"
                  >
                    Clear
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setKitchenMode((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-bold transition shrink-0 ${
                  kitchenMode
                    ? 'bg-amber-500/20 border-amber-400 text-amber-800'
                    : 'bg-[#EEF3FB] hover:bg-indigo-100 border-[#CBD7EA] text-slate-900'
                }`}
              >
                <ChefHat className="w-4 h-4" />
                {kitchenMode ? 'Exit Kitchen Display Mode' : 'Kitchen Display Mode'}
              </button>
            </div>

            {!kitchenMode && (
              <div className="rounded-2xl border border-[#DCE5F2] bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900">Café Menu &amp; Stock Controls</h3>
                  <span className="text-xs text-slate-500">{snackItems.length} items</span>
                </div>

                {snackMenuMsg && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-700">
                    {snackMenuMsg}
                  </div>
                )}
                {snackMenuErr && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-700">
                    {snackMenuErr}
                  </div>
                )}

                <form
                  onSubmit={createSnackItem}
                  className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-center"
                >
                  <input
                    type="text"
                    required
                    value={newSnackName}
                    onChange={(e) => setNewSnackName(e.target.value)}
                    placeholder="Item name (e.g. Cold Coffee)"
                    className="rounded-lg border border-[#CBD7EA] bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                  <select
                    value={newSnackCategory}
                    onChange={(e) => setNewSnackCategory(e.target.value as SnackCategory)}
                    className="rounded-lg border border-[#CBD7EA] bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="SNACK">SNACK</option>
                    <option value="DRINK">DRINK</option>
                    <option value="COMBO">COMBO</option>
                  </select>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={newSnackPrice}
                    onChange={(e) => setNewSnackPrice(e.target.value)}
                    placeholder="Price (₹)"
                    className="rounded-lg border border-[#CBD7EA] bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newSnackDescription}
                    onChange={(e) => setNewSnackDescription(e.target.value)}
                    placeholder="Short description"
                    className="rounded-lg border border-[#CBD7EA] bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newSnackImageUrl}
                      onChange={(e) => setNewSnackImageUrl(e.target.value)}
                      placeholder="Photo URL (optional)"
                      className="w-full min-w-0 rounded-lg border border-[#CBD7EA] bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setMediaPickerTarget({ kind: 'new-snack' })}
                      title="Pick photo from Media Library"
                      className="p-2 rounded-lg bg-white hover:bg-indigo-100 border border-[#CBD7EA] text-indigo-700 shrink-0"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={savingSnackItem}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-bold text-white transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {savingSnackItem ? 'Adding...' : 'Add Menu'}
                  </button>
                </form>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {snackItems.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-12 h-9 rounded-lg object-cover border border-[#DCE5F2] shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-emerald-600 font-bold">
                            ₹{Number(item.price).toFixed(0)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setMediaPickerTarget({ kind: 'snack', item })}
                          title="Change café item photo"
                          className="p-1.5 rounded-lg bg-white hover:bg-indigo-100 border border-[#CBD7EA] text-indigo-700 transition"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSnackAvailability(item)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 ${
                            item.available
                              ? 'bg-emerald-500/15 text-emerald-700 border border-emerald-500/30'
                              : 'bg-rose-500/15 text-rose-700 border border-rose-500/30'
                          }`}
                        >
                          {item.available ? 'In Stock' : 'Out'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSnackItem(item)}
                          title={`Delete ${item.name}`}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 border border-rose-200 text-rose-700 hover:text-white transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Batch Summary Bar */}
            <div className="rounded-2xl border border-amber-500/30 bg-amber-50 px-4 py-3 flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-700">
                <Flame className="w-4 h-4 text-orange-400" />
                Batch Total to Cook Now:
              </span>
              {Object.keys(batchTotals).length === 0 ? (
                <span className="text-xs text-slate-500">
                  No paid items queued or cooking right now.
                </span>
              ) : (
                Object.entries(batchTotals).map(([itemName, qty]) => (
                  <span
                    key={itemName}
                    className="px-3 py-1 rounded-full bg-white border border-amber-400/40 text-xs font-bold text-slate-900"
                  >
                    {qty}× {itemName}
                  </span>
                ))
              )}
            </div>

            {/* 3 Active KOT Columns */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
              {/* Column 1: Counter Verify */}
              <div className="rounded-2xl border border-amber-500/30 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-[#DCE5F2] pb-2.5">
                  <div>
                    <h3 className="text-sm font-bold text-amber-700">1. Counter Verify</h3>
                    <p className="text-[11px] text-slate-500">Unpaid Cash / UPI QR orders</p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-xs font-bold text-amber-800">
                    {verifyQueue.length}
                  </span>
                </div>
                {verifyQueue.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500">
                    No payments waiting verification.
                  </div>
                ) : (
                  <div className="space-y-3">{verifyQueue.map(renderKotCard)}</div>
                )}
              </div>

              {/* Column 2: Kitchen Queue */}
              <div className="rounded-2xl border border-indigo-500/35 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-[#DCE5F2] pb-2.5">
                  <div>
                    <h3 className="text-sm font-bold text-indigo-700">2. Kitchen Queue</h3>
                    <p className="text-[11px] text-slate-500">Paid KOT tickets ready to cook</p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-xs font-bold text-indigo-700">
                    {kitchenQueue.length}
                  </span>
                </div>
                {kitchenQueue.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500">
                    Kitchen queue is clear.
                  </div>
                ) : (
                  <div className="space-y-3">{kitchenQueue.map(renderKotCard)}</div>
                )}
              </div>

              {/* Column 3: Cooking Now */}
              <div className="rounded-2xl border border-sky-500/35 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-[#DCE5F2] pb-2.5">
                  <div>
                    <h3 className="text-sm font-bold text-sky-700">3. Cooking Now</h3>
                    <p className="text-[11px] text-slate-500">Preparing — mark delivered at booth</p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/40 text-xs font-bold text-sky-700">
                    {cookingQueue.length}
                  </span>
                </div>
                {cookingQueue.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500">
                    Nothing cooking at the moment.
                  </div>
                ) : (
                  <div className="space-y-3">{cookingQueue.map(renderKotCard)}</div>
                )}
              </div>
            </div>

            {/* Column 4: Collapsible Delivered & Cancelled History Drawer */}
            <div className="rounded-2xl border border-[#DCE5F2] bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setShowSnackHistory((prev) => !prev)}
                className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-[#EEF3FB] transition"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span className="text-sm font-bold text-slate-900">
                    4. Delivered &amp; Cancelled History ({historyQueue.length})
                  </span>
                  <span className="text-xs text-slate-500 hidden sm:inline">
                    — Check whether past player orders were delivered
                  </span>
                </div>
                {showSnackHistory ? (
                  <ChevronUp className="w-4 h-4 text-slate-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                )}
              </button>

              {showSnackHistory && (
                <div className="p-4 pt-2 border-t border-[#DCE5F2] space-y-2.5">
                  {historyQueue.length === 0 ? (
                    <div className="py-4 text-center text-xs text-slate-500">
                      No delivered or cancelled orders yet.
                    </div>
                  ) : (
                    historyQueue.map((ord) => {
                      const playerInfo = users.find((u) => u.username === ord.username);
                      return (
                        <div
                          key={ord.id}
                          className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs px-2 py-0.5 rounded bg-white border border-[#CBD7EA] text-indigo-700">
                                {ord.orderCode}
                              </span>
                              <span className="font-bold text-slate-900 text-xs">{ord.username}</span>
                              {playerInfo?.phone && (
                                <span className="text-[11px] text-slate-500">
                                  ({playerInfo.phone})
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded bg-[#EEF3FB] text-[11px] font-semibold text-amber-700">
                                {ord.stationCode}
                              </span>
                            </div>
                            <div className="text-xs text-slate-700">
                              {ord.items.map((i) => `${i.itemName} ×${i.quantity}`).join(' • ')} —{' '}
                              <strong className="text-emerald-600">
                                ₹{Number(ord.totalAmount).toFixed(2)}
                              </strong>{' '}
                              • {formatArenaDateTime(ord.createdAt)}
                            </div>
                          </div>

                          <span
                            className={`px-3 py-1 rounded-full border text-xs font-bold shrink-0 self-start sm:self-center ${
                              ord.status === 'DELIVERED'
                                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-700'
                                : 'bg-rose-500/15 border-rose-500/40 text-rose-700'
                            }`}
                          >
                            {ord.status === 'DELIVERED' ? 'DELIVERED ✓' : 'CANCELLED'}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {tab === 'media' && (
        <AdminMediaLibrary
          library={mediaLibrary}
          stations={stations}
          snackItems={snackItems}
          onRefresh={loadAll}
        />
      )}

      {tab === 'cms' && (
        <AdminCmsManager mediaLibrary={mediaLibrary} onRefreshMedia={loadAll} />
      )}

      {tab === 'sidebar' && (
        <AdminSidebarManagerPanel items={sidebarItems} onUpdated={setSidebarItems} />
      )}

      {tab === 'roles' && <AdminRolesPermissionsPanel />}

      {tab === 'smtp' && <AdminSmtpPanel />}
        </div>
      </div>

      <MediaPickerModal
        open={Boolean(mediaPickerTarget)}
        title={
          mediaPickerTarget?.kind === 'station'
            ? `Choose Photo for ${mediaPickerTarget.station.code}`
            : mediaPickerTarget?.kind === 'snack'
            ? `Choose Photo for ${mediaPickerTarget.item.name}`
            : mediaPickerTarget?.kind === 'new-snack'
            ? 'Pick Café Menu Photo'
            : 'Pick Station Photo'
        }
        defaultCategory={
          mediaPickerTarget?.kind === 'snack' || mediaPickerTarget?.kind === 'new-snack'
            ? 'SNACK'
            : 'STATION'
        }
        library={mediaLibrary}
        onSelect={handleMediaPickerSelect}
        onClose={() => setMediaPickerTarget(null)}
        onRefresh={loadAll}
      />
    </div>
  );
};
