import api from './api';
import type {
  AssignShipmentRequest,
  AutoAssignResult,
  BulkAssignResult,
  CodRemittanceDto,
  CourierDto,
  CreateCourierRequest,
  DispatchSummary,
  GetCodRemittancesParams,
  GetShipmentsParams,
  PagedResult,
  ShipmentListItem,
  ShipmentTracking,
} from '../types/delivery';

// baseURL của api đã có '/api' → path ở đây bắt đầu từ '/deliveries'.
export const deliveryService = {
  getShipments: async (
    params: GetShipmentsParams = {},
  ): Promise<PagedResult<ShipmentListItem>> => {
    // Delivery API trả plain JSON (không bọc ApiResponse) → dùng data trực tiếp.
    const { data } = await api.get<PagedResult<ShipmentListItem>>('/deliveries', {
      params: {
        status: params.status || undefined,
        storeId: params.storeId || undefined,
        date: params.date || undefined,
        unassigned: params.unassigned || undefined,
        stale: params.stale || undefined,
        page: params.page,
        pageSize: params.pageSize,
      },
    });
    return data;
  },

  // Khách xem vận đơn của đơn mình; backend trả 404 nếu đơn không thuộc user.
  getMyOrderTracking: async (orderId: string): Promise<ShipmentTracking> => {
    const { data } = await api.get<ShipmentTracking>(`/deliveries/my/order/${orderId}`);
    return data;
  },

  getCouriers: async (storeId?: string): Promise<CourierDto[]> => {
    const { data } = await api.get<CourierDto[]>('/deliveries/couriers', {
      params: storeId ? { storeId } : undefined,
    });
    return data;
  },

  // Tạo hồ sơ tài xế ở Delivery cho một user (mỗi user chỉ có 1 hồ sơ).
  createCourier: async (payload: CreateCourierRequest): Promise<CourierDto> => {
    const { data } = await api.post<CourierDto>('/deliveries/couriers', payload);
    return data;
  },

  assignShipment: async (shipmentId: string, courierId: string): Promise<void> => {
    await api.post(`/deliveries/${shipmentId}/assign`, {
      courierId,
    } satisfies AssignShipmentRequest);
  },

  // Admin huỷ vận đơn; state machine chỉ cho huỷ khi Pending/Assigned.
  cancelShipment: async (shipmentId: string): Promise<void> => {
    await api.patch(`/deliveries/${shipmentId}/status`, {
      status: 'Cancelled',
      note: 'Admin cancelled',
    });
  },

  // Gán nhiều đơn cùng lúc; backend trả số đơn thành công/lỗi kèm chi tiết lỗi.
  assignBulkShipments: async (
    shipmentIds: string[],
    courierId: string,
  ): Promise<BulkAssignResult> => {
    const { data } = await api.post<BulkAssignResult>('/deliveries/assign-bulk', {
      shipmentIds,
      courierId,
    });
    return data;
  },

  // Admin kích hoạt tự động gán các đơn quá hạn cho shipper rảnh.
  autoAssign: async (): Promise<AutoAssignResult> => {
    const { data } = await api.post<AutoAssignResult>('/deliveries/auto-assign');
    return data;
  },

  // Snapshot số đơn chờ/sắp hạn/quá hạn để hiển thị banner điều phối.
  getDispatchSummary: async (storeId?: string): Promise<DispatchSummary> => {
    const { data } = await api.get<DispatchSummary>('/deliveries/dispatch-summary', {
      params: storeId ? { storeId } : undefined,
    });
    return data;
  },

  // Gán lại toàn bộ chi nhánh tài xế phục vụ (1 tài xế có thể giao nhiều chi nhánh).
  updateCourierStores: async (courierId: string, storeIds: string[]): Promise<CourierDto> => {
    const { data } = await api.put<CourierDto>(`/deliveries/couriers/${courierId}/stores`, {
      storeIds,
    });
    return data;
  },

  // ── Đối soát COD ──────────────────────────────────────────────────────────
  getCodRemittances: async (
    params: GetCodRemittancesParams = {},
  ): Promise<PagedResult<CodRemittanceDto>> => {
    const { data } = await api.get<PagedResult<CodRemittanceDto>>(
      '/deliveries/cod/remittances',
      {
        params: {
          date: params.date || undefined,
          courierId: params.courierId || undefined,
          page: params.page,
          pageSize: params.pageSize,
        },
      },
    );
    return data;
  },

  aggregateCodRemittances: async (
    date?: string,
  ): Promise<{ date: string; changed: number }> => {
    const { data } = await api.post<{ date: string; changed: number }>(
      '/deliveries/cod/remittances/aggregate',
      null,
      { params: date ? { date } : undefined },
    );
    return data;
  },

  confirmCodRemittance: async (
    id: string,
    remittedAmount: number,
  ): Promise<CodRemittanceDto> => {
    const { data } = await api.post<CodRemittanceDto>(
      `/deliveries/cod/remittances/${id}/confirm`,
      { remittedAmount },
    );
    return data;
  },
};
