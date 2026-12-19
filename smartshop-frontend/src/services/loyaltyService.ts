import api from './api';
import type { ApiResponse } from '../types/auth';
import type { PagedResult } from '../types/product';
import type {
  CheckInStatusDto,
  LoyaltyAccountDto,
  MembershipStatusDto,
  PointTransactionDto,
  SpinConfigDto,
  SpinHistoryDto,
  SpinResultDto,
  UserVoucherDto,
} from '../types/loyalty';

export const loyaltyService = {
  getAccount: async (): Promise<LoyaltyAccountDto> => {
    const { data } = await api.get<ApiResponse<LoyaltyAccountDto>>('/loyalty');
    return data.data;
  },

  getTransactions: async (page = 1, pageSize = 20): Promise<PagedResult<PointTransactionDto>> => {
    const { data } = await api.get<ApiResponse<PagedResult<PointTransactionDto>>>('/loyalty/transactions', {
      params: { page, pageSize },
    });
    return data.data;
  },

  // ── Điểm danh ──────────────────────────────────────────────────────────
  getCheckInStatus: async (): Promise<CheckInStatusDto> => {
    const { data } = await api.get<ApiResponse<CheckInStatusDto>>('/loyalty/check-in');
    return data.data;
  },

  checkIn: async (): Promise<CheckInStatusDto> => {
    const { data } = await api.post<ApiResponse<CheckInStatusDto>>('/loyalty/check-in');
    return data.data;
  },

  // ── Vòng quay ──────────────────────────────────────────────────────────
  getSpinPrograms: async (): Promise<SpinConfigDto[]> => {
    const { data } = await api.get<ApiResponse<SpinConfigDto[]>>('/loyalty/spin');
    return data.data;
  },

  convertPointsToTickets: async (programId: string, tickets: number): Promise<number> => {
    const { data } = await api.post<ApiResponse<number>>('/loyalty/spin/tickets', { programId, tickets });
    return data.data;
  },

  spin: async (programId: string, clientRequestId: string): Promise<SpinResultDto> => {
    const { data } = await api.post<ApiResponse<SpinResultDto>>('/loyalty/spin', { programId, clientRequestId });
    return data.data;
  },

  getSpinHistory: async (page = 1, pageSize = 10): Promise<PagedResult<SpinHistoryDto>> => {
    const { data } = await api.get<ApiResponse<PagedResult<SpinHistoryDto>>>('/loyalty/spin/history', {
      params: { page, pageSize },
    });
    return data.data;
  },

  // ── Ví voucher ────────────────────────────────────────────────────────
  getVouchers: async (page = 1, pageSize = 20): Promise<PagedResult<UserVoucherDto>> => {
    const { data } = await api.get<ApiResponse<PagedResult<UserVoucherDto>>>('/loyalty/vouchers', {
      params: { page, pageSize },
    });
    return data.data;
  },

  // ── Hạng thành viên ────────────────────────────────────────────────────
  getMembership: async (): Promise<MembershipStatusDto> => {
    const { data } = await api.get<ApiResponse<MembershipStatusDto>>('/loyalty/membership');
    return data.data;
  },
};
