export type Role = 'PLAYER' | 'STAFF' | 'ADMIN';
export type StationType = 'PC' | 'PS5' | 'VR';
export type StationStatus = 'AVAILABLE' | 'MAINTENANCE';
export type BookingStatus = 'CONFIRMED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export interface User {
  id: number;
  username: string;
  email: string;
  phone?: string | null;
  emailVerified?: boolean;
  role: Role;
  staffRole?: string;
  permissions?: string[];
  walletBalance: number;
}

export interface BookedSlot {
  startTime: string;
  endTime: string;
  status: BookingStatus;
  playerCount?: number;
}

export interface Station {
  id: number;
  code: string;
  name: string;
  type: StationType;
  specs: string;
  hourlyRate: number;
  status: StationStatus;
  imageUrl?: string;
  maxCapacity?: number;
  currentPlayers?: number;
  occupiedNow?: boolean;
  occupiedUntil?: string | null;
  bookedSlots?: BookedSlot[];
}

export interface MembershipPlan {
  id: number;
  name: string;
  price: number;
  freeHours: number;
  discountPercent: number;
  durationDays: number;
  description: string;
}

export interface UserMembership {
  id: number;
  planName: string;
  discountPercent: number;
  remainingMinutes: number;
  startDate: string;
  expiryDate: string;
  active: boolean;
}

export interface BookingQuote {
  basePrice: number;
  freeMinutesUsed: number;
  discountPercent: number;
  discountApplied: number;
  finalPrice: number;
  membershipName: string | null;
  passExpiredBeforeSlot?: boolean;
}

export interface Booking {
  id: number;
  stationId: number;
  stationCode: string;
  stationName: string;
  stationType: StationType;
  stationImageUrl?: string;
  stationMaxCapacity?: number;
  playerUsername: string;
  playerPhone?: string | null;
  guestName?: string | null;
  guestPhone?: string | null;
  paymentSource?: string;
  playerCount?: number;
  checkInCode?: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  basePrice: number;
  discountApplied: number;
  finalPrice: number;
  refundedAmount?: number;
  usedFreeMinutes: number;
  status: BookingStatus;
}

export type SlotStatus = 'FREE' | 'BOOKED' | 'BUFFER' | 'PAST' | 'MAINTENANCE';

export interface TimeSlotView {
  startTime: string;
  endTime: string;
  timeLabel: string;
  status: SlotStatus;
}

export interface StationAvailability {
  stationId: number;
  date: string;
  timezone: string;
  durationMinutes: number;
  slots: TimeSlotView[];
}

export interface WaitlistEntry {
  id: number;
  stationId: number;
  stationCode: string;
  stationName: string;
  preferredDate: string;
  notified: boolean;
  notifiedAt: string | null;
  createdAt: string;
}

export interface BookingPolicy {
  turnaroundBufferMinutes: number;
  noShowGraceMinutes: number;
  fullRefundMinMinutes: number;
  partialRefundMinMinutes: number;
  maxAdvanceDays: number;
  maxConcurrentPerUser?: number;
  arenaOpenTime: string;
  arenaCloseTime: string;
  arenaTimezone?: string;
  allowedDurations?: number[];
}

export interface AdminUserSummary {
  id: number;
  username: string;
  email: string;
  phone?: string | null;
  role: Role;
  walletBalance: number;
}

export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';

export interface SupportTicket {
  id: number;
  ticketCode: string;
  name: string;
  email: string;
  topic: string;
  message: string;
  status: TicketStatus;
  adminReply: string | null;
  createdAt: string;
  updatedAt: string;
}

export type TransactionType =
  | 'TOPUP'
  | 'BOOKING_PAYMENT'
  | 'MEMBERSHIP_PURCHASE'
  | 'SNACK_ORDER'
  | 'REFUND';

export interface WalletTransaction {
  id: number;
  amount: number;
  balanceAfter: number;
  type: TransactionType;
  description: string;
  paymentMethod: string | null;
  paymentReference: string | null;
  createdAt: string;
}

export type SnackCategory = 'SNACK' | 'DRINK';
export type SnackOrderStatus = 'PENDING_PAYMENT' | 'PAID' | 'PREPARING' | 'DELIVERED' | 'CANCELLED';

export interface SnackItem {
  id: number;
  name: string;
  category: SnackCategory;
  description: string;
  price: number;
  imageUrl: string;
  available: boolean;
  sortOrder: number;
}

export interface SnackMenuResponse {
  upiId: string;
  payeeName: string;
  items: SnackItem[];
}

export interface SnackOrderItem {
  id: number;
  snackItemId: number;
  itemName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface SnackOrder {
  id: number;
  orderCode: string;
  username: string;
  stationCode: string;
  paymentMethod: string;
  upiReference: string | null;
  totalAmount: number;
  status: SnackOrderStatus;
  createdAt: string;
  items: SnackOrderItem[];
}

export type MediaCategory = 'STATION' | 'SNACK' | 'GAME' | 'PASS' | 'VIDEO' | 'BANNER' | 'OTHER';
export type MediaAssetType = 'IMAGE' | 'VIDEO';

export interface MediaAsset {
  id: number;
  title: string;
  category: MediaCategory;
  mediaType: MediaAssetType;
  originalFilename: string;
  storedFilename: string;
  contentType: string;
  fileSize: number;
  url: string;
  uploadedBy: string;
  createdAt: string;
}

export interface BuiltInMediaAsset {
  id: string;
  title: string;
  category: MediaCategory;
  mediaType: MediaAssetType;
  url: string;
}

export interface MediaLibraryResponse {
  uploaded: MediaAsset[];
  builtIn: BuiltInMediaAsset[];
  slots?: Record<string, string>;
}

export interface CmsAnnouncementContent {
  enabled: boolean;
  badge: string;
  message: string;
  ctaLabel: string;
  ctaPath: string;
  tone: 'indigo' | 'emerald' | 'amber';
}

export interface CmsHeroContent {
  badgeText: string;
  hoursLabel: string;
  headingPrefix: string;
  morphWords: string[];
  subtitle: string;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  tertiaryCtaLabel: string;
  zoneBannerLabel: string;
}

export interface CmsSiteInfoContent {
  brandTagline: string;
  footerZonesLabel: string;
  email: string;
  phone: string;
  hours: string;
  address: string;
  supportHint: string;
}

export interface CmsBlockRecord {
  blockKey: string;
  section: string;
  title: string;
  content: Record<string, unknown>;
  published: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface AdminSidebarItem {
  id: number;
  tabKey: string;
  label: string;
  permissionKey: string;
  visible: boolean;
  sortOrder: number;
}

export interface PermissionMeta {
  key: string;
  label: string;
  description: string;
}

export interface RoleDefinition {
  id: number;
  name: string;
  label: string;
  description: string;
  baseRole: Role;
  permissions: string[];
  systemRole: boolean;
}

export interface UserRoleSummary {
  id: number;
  username: string;
  email: string;
  role: Role;
  staffRole: string;
  permissions: string[];
}

export interface SmtpConfig {
  enabled: boolean;
  provider: string;
  host: string;
  port: number;
  username: string;
  hasPassword: boolean;
  fromEmail: string;
  fromName: string;
  useTls: boolean;
  updatedAt?: string;
}
