import type { ShipmentStatus } from '../types/delivery';

// Khớp Shipment.MaxDeliveryAttempts ở backend.
export const MAX_DELIVERY_ATTEMPTS = 3;

// Thứ tự trạng thái bình thường để vẽ thanh tiến trình.
export const DELIVERY_FLOW: ShipmentStatus[] = [
  'Assigned',
  'PickedUp',
  'OutForDelivery',
  'Delivered',
];
