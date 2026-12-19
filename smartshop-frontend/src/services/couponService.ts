import api from './api';
import type { ApiResponse } from '../types/auth';

export interface ValidateCouponResult {
  discountAmount: number;
  finalAmount: number;
  originalAmount: number;
  /** Voucher gắn sản phẩm: id món để tính lại đúng 1 đơn vị khi giỏ thay đổi. */
  productId?: string | null;
}

// DiscountType: 1 = Percentage, 2 = FixedAmount
export interface CouponDto {
  id: string;
  code: string;
  discountType: 1 | 2;
  discountValue: number;
  minOrderValue: number;
  maxUsage: number;
  usedQuantity: number;
  expiresAt: string;
  description: string | null;
}

export interface CreateCouponRequest {
  code: string;
  discountType: 1 | 2;
  discountValue: number;
  minOrderValue: number;
  maxUsage: number;
  expiresAt: string;
  description?: string;
}

export interface CouponPagedResult {
  items: CouponDto[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface BulkActionResult {
  succeeded: number;
  failed: number;
  errors: { itemId: string; message: string }[];
}

export const couponService = {
  async validate(code: string, orderTotal: number, productUnitPrice?: number): Promise<ValidateCouponResult> {
    const response = await api.post<ApiResponse<ValidateCouponResult>>('/coupons/validate', {
      code,
      orderTotal,
      productUnitPrice,
    });
    return response.data.data!;
  },

  async getAll(params?: { page?: number; pageSize?: number; search?: string; isExpired?: boolean }): Promise<CouponPagedResult> {
    const response = await api.get<ApiResponse<CouponPagedResult>>('/coupons', { params });
    return response.data.data!;
  },

  async create(req: CreateCouponRequest): Promise<CouponDto> {
    const response = await api.post<ApiResponse<CouponDto>>('/coupons', req);
    return response.data.data!;
  },

  async remove(code: string): Promise<void> {
    await api.delete(`/coupons/${code}`);
  },

  async bulkDelete(couponIds: string[]): Promise<BulkActionResult> {
    const response = await api.post<ApiResponse<BulkActionResult>>('/coupons/bulk-actions', { couponIds });
    return response.data.data!;
  },
};
