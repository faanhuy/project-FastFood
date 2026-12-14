import api from './api';
import type { ApiResponse } from '../types/auth';
import type {
  AvailableShipmentDto,
  GetAvailableShipmentsParams,
  GetMyShipmentsParams,
  PagedResult,
  ShipmentDetail,
  ShipmentListItem,
  UpdateShipmentStatusRequest,
} from '../types/delivery';

// Delivery API trả plain JSON (không bọc ApiResponse) → dùng response.data trực tiếp.
export const deliveryService = {
  getMyShipments: async (
    params: GetMyShipmentsParams = {},
  ): Promise<PagedResult<ShipmentListItem>> => {
    const { data } = await api.get<PagedResult<ShipmentListItem>>('/deliveries/my', {
      params: {
        status: params.status || undefined,
        active: params.active || undefined,
        page: params.page,
        pageSize: params.pageSize,
      },
    });
    return data;
  },

  // Chợ đơn: chỉ đơn Pending chưa gán, thuộc store tài xế phục vụ và còn hạn SLA.
  getAvailableShipments: async (
    params: GetAvailableShipmentsParams = {},
  ): Promise<PagedResult<AvailableShipmentDto>> => {
    const { data } = await api.get<PagedResult<AvailableShipmentDto>>('/deliveries/available', {
      params: {
        page: params.page,
        pageSize: params.pageSize,
      },
    });
    return data;
  },

  // Nhận đơn: backend trả 409 nếu đơn đã bị người khác nhận hoặc hết hạn SLA.
  claimShipment: async (id: string): Promise<ShipmentDetail> => {
    const { data } = await api.post<ShipmentDetail>(`/deliveries/${id}/claim`);
    return data;
  },

  getMyShipment: async (id: string): Promise<ShipmentDetail> => {
    const { data } = await api.get<ShipmentDetail>(`/deliveries/my/${id}`);
    return data;
  },

  // State machine kiểm tra ở backend; FE chỉ gửi trạng thái mong muốn.
  updateShipmentStatus: async (
    id: string,
    payload: UpdateShipmentStatusRequest,
  ): Promise<ShipmentDetail> => {
    const { data } = await api.patch<ShipmentDetail>(`/deliveries/${id}/status`, payload);
    return data;
  },

  // Upload ảnh bằng chứng lên Core (endpoint riêng cho role Courier), trả về URL lưu file.
  uploadProof: async (file: File): Promise<string> => {
    const form = new FormData();
    form.append('file', file);
    const { data } = await api.post<ApiResponse<{ url: string }>>(
      '/files/upload/delivery-proof',
      form,
    );
    return data.data.url;
  },
};
