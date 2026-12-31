import type { CheckInStatusDto, SpinConfigDto, SpinResultDto } from '../../types/loyalty';

/**
 * Mock state để kiểm tra nhanh UI (không import vào production, không gọi API).
 * Các giá trị này chỉ dùng để stub response trong devtools / test.
 */
export const CHECK_IN_MOCK = {
  chuaDiemDanh: {
    enabled: true,
    checkedInToday: false,
    currentStreak: 2,
    nextDayIndex: 3,
    cycleDays: 7,
    lastCheckInDate: '2026-12-29T08:00:00',
    nextCheckInAt: null,
    nextReward: null,
    rewards: Array.from({ length: 7 }, (_, i) => ({
      id: `r${i + 1}`,
      dayIndex: i + 1,
      label: `Mốc ngày ${i + 1}`,
      rewardType: 'Points',
      points: (i + 1) * 10,
      spinTickets: 0,
      quantity: 1,
    })),
  },
  daDiemDanh: {
    enabled: true,
    checkedInToday: true,
    currentStreak: 3,
    nextDayIndex: 4,
    cycleDays: 7,
    lastCheckInDate: '2026-12-30T08:00:00',
    nextCheckInAt: new Date(Date.now() + 11 * 3600000 + 40 * 60000).toISOString(),
    nextReward: null,
    rewards: Array.from({ length: 7 }, (_, i) => ({
      id: `r${i + 1}`,
      dayIndex: i + 1,
      label: `Mốc ngày ${i + 1}`,
      rewardType: 'Points',
      points: (i + 1) * 10,
      spinTickets: 0,
      quantity: 1,
    })),
  },
} satisfies Record<'chuaDiemDanh' | 'daDiemDanh', CheckInStatusDto>;

const MOCK_PRIZES: SpinConfigDto['prizes'] = [
  { id: 'p1', label: '+20 điểm', color: '#f43f5e', prizeType: 'Points', points: 20, spinTickets: 0 },
  { id: 'p2', label: 'Chúc bạn may mắn lần sau', color: '#f59e0b', prizeType: 'None', points: 0, spinTickets: 0 },
  { id: 'p3', label: 'Voucher giảm 50% đơn hàng từ 100k', color: '#10b981', prizeType: 'Voucher', points: 0, spinTickets: 0 },
  { id: 'p4', label: '+180 điểm', color: '#3b82f6', prizeType: 'Points', points: 180, spinTickets: 0 },
  { id: 'p5', label: '+1 vé quay', color: '#8b5cf6', prizeType: 'SpinTicket', points: 0, spinTickets: 1 },
];

const BASE_SPIN: SpinConfigDto = {
  programId: 'prog-mock',
  enabled: true,
  name: 'Vòng quay may mắn',
  headerTitle: 'Vòng quay may mắn',
  headerSubtitle: 'Dùng vé quay để nhận quà mỗi ngày.',
  bannerImageUrl: null,
  pointsPerTicket: 100,
  maxTicketsPerDayFromPoints: 5,
  dailySpinLimit: 3,
  availableTickets: 2,
  ticketsConvertedToday: 0,
  spinsToday: 1,
  pointBalance: 1250,
  prizes: MOCK_PRIZES,
};

export const SPIN_MOCK = {
  sanSang: BASE_SPIN,
  dangQuay: { ...BASE_SPIN, availableTickets: 1 },
  hetVe: { ...BASE_SPIN, availableTickets: 0 },
  trungThuong: {
    ...BASE_SPIN,
    availableTickets: 1,
    spinsToday: 2,
  },
} satisfies Record<'sanSang' | 'dangQuay' | 'hetVe' | 'trungThuong', SpinConfigDto>;

export const SPIN_RESULT_MOCK: SpinResultDto = {
  prizeId: 'p3',
  label: 'Voucher giảm 50% đơn hàng từ 100k',
  prizeType: 'Voucher',
  points: 0,
  spinTickets: 0,
  voucherId: 'v-mock-1',
  voucherCode: 'SMARTSHOP-2026',
  remainingTickets: 1,
  programId: 'prog-mock',
};
