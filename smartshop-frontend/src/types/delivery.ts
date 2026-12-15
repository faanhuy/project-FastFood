// Delivery service API trả plain JSON (không bọc ApiResponse) → type ở đây mirror đúng DTO backend.

export type ShipmentStatus =
  | 'Pending'
  | 'Assigned'
  | 'PickedUp'
  | 'OutForDelivery'
  | 'Delivered'
  | 'Failed'
  | 'ReturnedToStore'
  | 'Cancelled';

// Thứ tự khớp enum ShipmentStatus của backend, dùng cho dropdown filter.
export const SHIPMENT_STATUSES: ShipmentStatus[] = [
  'Pending',
  'Assigned',
  'PickedUp',
  'OutForDelivery',
  'Delivered',
  'Failed',
  'ReturnedToStore',
  'Cancelled',
];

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
  // Thời gian chờ điều phối (phút) + cờ SLA do backend tính theo config.
  waitingMinutes: number;
  isNearDeadline: boolean;
  isOverdue: boolean;
}

// Khách theo dõi vận đơn của đơn mình (GET /api/deliveries/my/order/{orderId}).
export interface ShipmentTrackingEvent {
  fromStatus: ShipmentStatus;
  toStatus: ShipmentStatus;
  occurredAt: string;
  note: string | null;
}

export interface ShipmentTracking {
  code: string;
  status: ShipmentStatus;
  courierName: string | null;
  courierPhone: string | null;
  attemptCount: number;
  deliveredAt: string | null;
  proofImageUrl: string | null;
  createdAt: string;
  events: ShipmentTrackingEvent[];
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface CourierDto {
  id: string;
  userId: string;
  storeIds: string[];
  name: string;
  phone: string;
  vehicle: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface GetShipmentsParams {
  status?: ShipmentStatus;
  storeId?: string;
  date?: string;
  // true = chỉ lấy đơn chưa gán tài xế (CourierId null).
  unassigned?: boolean;
  // true = chỉ đơn Pending chưa gán đã chờ quá SLA (backend sắp xếp cũ nhất trước).
  stale?: boolean;
  page?: number;
  pageSize?: number;
}

export interface DispatchAlert {
  shipmentId: string;
  code: string;
  waitingMinutes: number;
  level: 'near' | 'overdue';
}

// Snapshot điều phối cho banner + cảnh báo SLA (GET /deliveries/dispatch-summary).
export interface DispatchSummary {
  unassignedCount: number;
  nearDeadlineCount: number;
  overdueCount: number;
  oldestWaitingMinutes: number | null;
  alerts: DispatchAlert[];
}

export interface BulkAssignError {
  shipmentId: string;
  message: string;
}

export interface BulkAssignResult {
  succeeded: number;
  failed: number;
  errors: BulkAssignError[];
}

export interface AutoAssignResult {
  assigned: number;
  skipped: number;
}

export interface CodRemittanceDto {
  id: string;
  courierId: string;
  date: string;
  expectedAmount: number;
  remittedAmount: number;
  status: 'Pending' | 'Confirmed';
  confirmedAt: string | null;
}

export interface GetCodRemittancesParams {
  date?: string;
  courierId?: string;
  page?: number;
  pageSize?: number;
}

export interface AssignShipmentRequest {
  courierId: string;
}

export interface CreateCourierRequest {
  userId: string;
  storeIds: string[];
  name: string;
  phone: string;
  vehicle?: string | null;
}
