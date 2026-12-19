import api from './api';
import type { ApiResponse } from '../types/auth';
import type {
  CheckInProgramDto,
  CheckInRewardInput,
  LoyaltySettingDto,
  MembershipProgramDto,
  MembershipTierInput,
  SpinPrizeInput,
  SpinProgramDto,
  UserVoucherDto,
  VoucherTemplateDto,
} from '../types/loyalty';

// ── Payload types ────────────────────────────────────────────────────────
export interface CheckInProgramPayload {
  name: string;
  description?: string | null;
  startAt: string;
  endAt: string;
  missPolicy: 'KeepStreak' | 'ResetStreak';
  cycleDays: number;
  loopAfterCycle: boolean;
  rewards: CheckInRewardInput[];
}

export interface SpinProgramPayload {
  name: string;
  headerTitle: string;
  headerSubtitle?: string | null;
  bannerImageUrl?: string | null;
  startAt: string;
  endAt: string;
  pointsPerTicket: number;
  maxTicketsPerDayFromPoints: number;
  dailySpinLimit: number;
  prizes: SpinPrizeInput[];
}

export interface MembershipProgramPayload {
  name: string;
  startAt?: string | null;
  endAt?: string | null;
  tiers: MembershipTierInput[];
}

export interface VoucherTemplatePayload {
  name: string;
  description?: string | null;
  discountType: 'Percentage' | 'FixedAmount';
  discountValue: number;
  maxDiscount?: number | null;
  minOrderValue: number;
  validDays: number;
  productId?: string | null;
  categoryId?: string | null;
}

export const adminLoyaltyService = {
  // ── Settings ──────────────────────────────────────────────────────────
  getSettings: async (): Promise<LoyaltySettingDto[]> => {
    const { data } = await api.get<ApiResponse<LoyaltySettingDto[]>>('/admin/loyalty/settings');
    return data.data;
  },

  updateSetting: async (key: string, value: string): Promise<LoyaltySettingDto> => {
    const { data } = await api.put<ApiResponse<LoyaltySettingDto>>('/admin/loyalty/settings', { key, value });
    return data.data;
  },

  // ── Điểm danh ─────────────────────────────────────────────────────────
  getCheckInPrograms: async (): Promise<CheckInProgramDto[]> => {
    const { data } = await api.get<ApiResponse<CheckInProgramDto[]>>('/admin/loyalty/check-in-programs');
    return data.data;
  },

  createCheckInProgram: async (payload: CheckInProgramPayload): Promise<CheckInProgramDto> => {
    const { data } = await api.post<ApiResponse<CheckInProgramDto>>('/admin/loyalty/check-in-programs', payload);
    return data.data;
  },

  updateCheckInProgram: async (id: string, payload: CheckInProgramPayload): Promise<CheckInProgramDto> => {
    const { data } = await api.put<ApiResponse<CheckInProgramDto>>(`/admin/loyalty/check-in-programs/${id}`, payload);
    return data.data;
  },

  setCheckInProgramActive: async (id: string, isActive: boolean): Promise<void> => {
    await api.patch(`/admin/loyalty/check-in-programs/${id}/active`, { isActive });
  },

  deleteCheckInProgram: async (id: string): Promise<void> => {
    await api.delete(`/admin/loyalty/check-in-programs/${id}`);
  },

  // ── Vòng quay ─────────────────────────────────────────────────────────
  getSpinPrograms: async (): Promise<SpinProgramDto[]> => {
    const { data } = await api.get<ApiResponse<SpinProgramDto[]>>('/admin/loyalty/spin-programs');
    return data.data;
  },

  createSpinProgram: async (payload: SpinProgramPayload): Promise<SpinProgramDto> => {
    const { data } = await api.post<ApiResponse<SpinProgramDto>>('/admin/loyalty/spin-programs', payload);
    return data.data;
  },

  updateSpinProgram: async (id: string, payload: SpinProgramPayload): Promise<SpinProgramDto> => {
    const { data } = await api.put<ApiResponse<SpinProgramDto>>(`/admin/loyalty/spin-programs/${id}`, payload);
    return data.data;
  },

  setSpinProgramActive: async (id: string, isActive: boolean): Promise<void> => {
    await api.patch(`/admin/loyalty/spin-programs/${id}/active`, { isActive });
  },

  deleteSpinProgram: async (id: string): Promise<void> => {
    await api.delete(`/admin/loyalty/spin-programs/${id}`);
  },

  // ── Hạng thành viên ───────────────────────────────────────────────────
  getMembershipPrograms: async (): Promise<MembershipProgramDto[]> => {
    const { data } = await api.get<ApiResponse<MembershipProgramDto[]>>('/admin/loyalty/membership-programs');
    return data.data;
  },

  createMembershipProgram: async (payload: MembershipProgramPayload): Promise<MembershipProgramDto> => {
    const { data } = await api.post<ApiResponse<MembershipProgramDto>>('/admin/loyalty/membership-programs', payload);
    return data.data;
  },

  updateMembershipProgram: async (id: string, payload: MembershipProgramPayload): Promise<MembershipProgramDto> => {
    const { data } = await api.put<ApiResponse<MembershipProgramDto>>(`/admin/loyalty/membership-programs/${id}`, payload);
    return data.data;
  },

  setMembershipProgramActive: async (id: string, isActive: boolean): Promise<void> => {
    await api.patch(`/admin/loyalty/membership-programs/${id}/active`, { isActive });
  },

  deleteMembershipProgram: async (id: string): Promise<void> => {
    await api.delete(`/admin/loyalty/membership-programs/${id}`);
  },

  // ── Voucher template ─────────────────────────────────────────────────
  getVoucherTemplates: async (): Promise<VoucherTemplateDto[]> => {
    const { data } = await api.get<ApiResponse<VoucherTemplateDto[]>>('/admin/loyalty/voucher-templates');
    return data.data;
  },

  createVoucherTemplate: async (payload: VoucherTemplatePayload): Promise<VoucherTemplateDto> => {
    const { data } = await api.post<ApiResponse<VoucherTemplateDto>>('/admin/loyalty/voucher-templates', payload);
    return data.data;
  },

  updateVoucherTemplate: async (id: string, payload: VoucherTemplatePayload): Promise<VoucherTemplateDto> => {
    const { data } = await api.put<ApiResponse<VoucherTemplateDto>>(`/admin/loyalty/voucher-templates/${id}`, payload);
    return data.data;
  },

  setVoucherTemplateActive: async (id: string, isActive: boolean): Promise<void> => {
    await api.patch(`/admin/loyalty/voucher-templates/${id}/active`, { isActive });
  },

  deleteVoucherTemplate: async (id: string): Promise<void> => {
    await api.delete(`/admin/loyalty/voucher-templates/${id}`);
  },

  grantVoucher: async (userIds: string[], templateId: string): Promise<UserVoucherDto[]> => {
    const { data } = await api.post<ApiResponse<UserVoucherDto[]>>('/admin/loyalty/vouchers/grant', {
      userIds,
      templateId,
      sourceType: 'Admin',
    });
    return data.data;
  },
};
