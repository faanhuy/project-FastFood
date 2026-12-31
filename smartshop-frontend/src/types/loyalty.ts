// ── Tài khoản điểm hiện có ────────────────────────────────────────────────
export interface LoyaltyAccountDto {
  id: string;
  userId: string;
  totalPoints: number;
  lifetimePoints: number;
  tier: 'Bronze' | 'Silver' | 'Gold' | 'Platinum';
  nextTierPoints: number;
  nextTier?: string;
  pointsValueVnd: number;
}

export type PointTransactionType =
  | 'Earn'
  | 'Redeem'
  | 'Expire'
  | 'Adjust'
  | 'Reverse'
  | 'Refund'
  | 'CheckIn'
  | 'SpinTicketPurchase'
  | 'SpinReward';

export interface PointTransactionDto {
  id: string;
  points: number;
  type: PointTransactionType;
  note?: string;
  orderId?: string;
  createdAt: string;
}

// ── Enum string khớp JsonStringEnumConverter của backend ──────────────────
export type RewardType = 'Points' | 'SpinTicket' | 'Voucher' | 'Product' | 'Combo';
export type SpinPrizeType = 'None' | 'Voucher' | 'Product' | 'Points' | 'SpinTicket';
export type CheckInMissPolicy = 'KeepStreak' | 'ResetStreak';
export type VoucherSourceType = 'CheckIn' | 'Spin' | 'Admin';
export type UserVoucherStatus = 'Available' | 'Used' | 'Expired';
export type LoyaltyDiscountType = 'Percentage' | 'FixedAmount';

// ── Điểm danh ────────────────────────────────────────────────────────────
export interface CheckInDayRewardDto {
  id: string;
  dayIndex: number;
  label: string;
  imageUrl?: string | null;
  rewardType: RewardType;
  points: number;
  spinTickets: number;
  voucherTemplateId?: string | null;
  productId?: string | null;
  quantity: number;
}

export interface CheckInProgramDto {
  id: string;
  name: string;
  description?: string | null;
  startAt: string;
  endAt: string;
  isActive: boolean;
  missPolicy: CheckInMissPolicy;
  cycleDays: number;
  loopAfterCycle: boolean;
  rewards: CheckInDayRewardDto[];
  createdAt: string;
}

export interface CheckInRewardInput {
  dayIndex: number;
  label: string;
  rewardType: RewardType;
  points: number;
  spinTickets: number;
  voucherTemplateId?: string | null;
  productId?: string | null;
  quantity: number;
  imageUrl?: string | null;
}

export interface CheckInStatusDto {
  enabled: boolean;
  reason?: string | null;
  checkedInToday: boolean;
  currentStreak: number;
  nextDayIndex: number;
  cycleDays: number;
  lastCheckInDate?: string | null;
  nextCheckInAt?: string | null;
  nextReward?: CheckInDayRewardDto | null;
  rewards: CheckInDayRewardDto[];
}

// ── Vòng quay ────────────────────────────────────────────────────────────
export interface SpinPrizeDto {
  id: string;
  label: string;
  imageUrl?: string | null;
  color?: string | null;
  weight: number;
  prizeType: SpinPrizeType;
  remainingQuantity?: number | null;
  points: number;
  spinTickets: number;
  voucherTemplateId?: string | null;
  productId?: string | null;
  sortOrder: number;
}

export interface SpinProgramDto {
  id: string;
  name: string;
  headerTitle: string;
  headerSubtitle?: string | null;
  bannerImageUrl?: string | null;
  startAt: string;
  endAt: string;
  isActive: boolean;
  pointsPerTicket: number;
  maxTicketsPerDayFromPoints: number;
  dailySpinLimit: number;
  prizes: SpinPrizeDto[];
  createdAt: string;
}

export interface SpinPrizeInput {
  label: string;
  prizeType: SpinPrizeType;
  weight: number;
  remainingQuantity?: number | null;
  points: number;
  spinTickets: number;
  voucherTemplateId?: string | null;
  productId?: string | null;
  imageUrl?: string | null;
  color?: string | null;
  sortOrder: number;
}

export interface SpinPrizePublicDto {
  id: string;
  label: string;
  imageUrl?: string | null;
  color?: string | null;
  prizeType: SpinPrizeType;
  points: number;
  spinTickets: number;
}

export interface SpinConfigDto {
  programId: string;
  enabled: boolean;
  reason?: string | null;
  name: string;
  headerTitle: string;
  headerSubtitle?: string | null;
  bannerImageUrl?: string | null;
  pointsPerTicket: number;
  maxTicketsPerDayFromPoints: number;
  dailySpinLimit: number;
  availableTickets: number;
  ticketsConvertedToday: number;
  spinsToday: number;
  pointBalance: number;
  prizes: SpinPrizePublicDto[];
}

export interface SpinResultDto {
  prizeId: string;
  label: string;
  prizeType: SpinPrizeType;
  points: number;
  spinTickets: number;
  voucherId?: string | null;
  voucherCode?: string | null;
  remainingTickets: number;
  programId: string;
}

export interface SpinHistoryDto {
  id: string;
  programId: string;
  programName?: string | null;
  prizeLabel: string;
  prizeType: SpinPrizeType;
  points: number;
  spinTickets: number;
  voucherCode?: string | null;
  costTickets: number;
  createdAt: string;
}

// ── Hạng thành viên ──────────────────────────────────────────────────────
export interface MembershipTierDto {
  id: string;
  name: string;
  minSpend: number;
  level: number;
  color?: string | null;
  iconUrl?: string | null;
  benefitsJson?: string | null;
}

export interface MembershipProgramDto {
  id: string;
  name: string;
  isActive: boolean;
  startAt?: string | null;
  endAt?: string | null;
  tiers: MembershipTierDto[];
  createdAt: string;
}

export interface MembershipTierInput {
  name: string;
  minSpend: number;
  level: number;
  color?: string | null;
  iconUrl?: string | null;
  benefitsJson?: string | null;
}

export interface MembershipStatusDto {
  enabled: boolean;
  reason?: string | null;
  tierId?: string | null;
  tierName?: string | null;
  level: number;
  color?: string | null;
  totalSpend: number;
  nextTierName?: string | null;
  nextTierMinSpend?: number | null;
  spendToNextTier?: number | null;
  pointBalance: number;
  tiers: MembershipTierDto[];
}

// ── Voucher ──────────────────────────────────────────────────────────────
export interface VoucherTemplateDto {
  id: string;
  name: string;
  description?: string | null;
  discountType: LoyaltyDiscountType;
  discountValue: number;
  maxDiscount?: number | null;
  minOrderValue: number;
  validDays: number;
  productId?: string | null;
  categoryId?: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface UserVoucherDto {
  id: string;
  couponId: string;
  code: string;
  name: string;
  description?: string | null;
  discountType: LoyaltyDiscountType;
  discountValue: number;
  maxDiscount?: number | null;
  minOrderValue: number;
  productId?: string | null;
  issuedAt: string;
  expiresAt: string;
  status: UserVoucherStatus;
  sourceType: VoucherSourceType;
}

// ── Cấu hình tích điểm ───────────────────────────────────────────────────
export interface LoyaltySettingDto {
  key: string;
  value: string;
  dataType: string;
  description?: string | null;
}
