export type ShipmentStatus =
  | 'Pending'
  | 'Assigned'
  | 'PickedUp'
  | 'OutForDelivery'
  | 'Delivered'
  | 'Failed'
  | 'ReturnedToStore'
  | 'Cancelled';

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface ShipmentListItem {
  id: string;
  orderId: string;
  storeId: string;
  code: string;
  status: ShipmentStatus;
  courierId: string | null;
  courierName: string | null;
  recipientName: string;
  recipientPhone: string;
  addressLine: string;
  wardName: string | null;
  provinceName: string | null;
  codExpected: number;
  codCollected: number;
  createdAt: string;
}

export interface ShipmentDetail {
  id: string;
  orderId: string;
  code: string;
  status: ShipmentStatus;
  courierId: string | null;
  recipientName: string;
  recipientPhone: string;
  addressLine: string;
  wardName: string | null;
  provinceName: string | null;
  codExpected: number;
  codCollected: number;
  attemptCount: number;
  deliveredAt: string | null;
  createdAt: string;
}

/** Đơn trong "chợ đơn" tài xế có thể tự nhận (GET /deliveries/available). */
export interface AvailableShipmentDto {
  id: string;
  storeId: string;
  code: string;
  recipientName: string;
  recipientPhone: string;
  addressLine: string;
  wardName: string | null;
  provinceName: string | null;
  codExpected: number;
  createdAt: string;
  /** Số phút còn lại trước khi hết hạn SLA; đơn quá hạn không được trả về. */
  remainingMinutes: number;
}

export interface GetAvailableShipmentsParams {
  page?: number;
  pageSize?: number;
}

export interface GetMyShipmentsParams {
  status?: ShipmentStatus | '';
  // true = chỉ đơn còn việc (đã nhận, đã lấy hàng, đang giao).
  active?: boolean;
  page?: number;
  pageSize?: number;
}

/** Payload PATCH /deliveries/{id}/status. Note bắt buộc khi Failed (backend validate). */
export interface UpdateShipmentStatusRequest {
  status: ShipmentStatus;
  note?: string;
  proofImageUrl?: string;
  codCollected?: number;
  /** Id client sinh cho hành động; backend dedupe để retry không áp dụng 2 lần. */
  clientEventId?: string;
}

/** Các trạng thái tài xế thực sự còn việc để làm. */
export const ACTIVE_SHIPMENT_STATUSES: ShipmentStatus[] = [
  'Assigned',
  'PickedUp',
  'OutForDelivery',
];

/** Thông báo trong app tài xế; TitleKey/MessageKey do app dịch theo locale. */
export interface DriverNotificationDto {
  id: string;
  titleKey: string;
  messageKey: string;
  paramsJson: string | null;
  isRead: boolean;
  readAt: string | null;
  shipmentId: string | null;
  orderId: string | null;
  createdAt: string;
}

export interface DriverNotificationListDto {
  items: DriverNotificationDto[];
  unreadCount: number;
}
