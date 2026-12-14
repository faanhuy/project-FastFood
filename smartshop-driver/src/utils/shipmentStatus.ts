import type { ShipmentStatus } from '../types/delivery';

export const STATUS_BADGE: Record<ShipmentStatus, string> = {
  Pending: 'bg-amber-100 text-amber-700',
  Assigned: 'bg-blue-100 text-blue-700',
  PickedUp: 'bg-indigo-100 text-indigo-700',
  OutForDelivery: 'bg-purple-100 text-purple-700',
  Delivered: 'bg-green-100 text-green-700',
  Failed: 'bg-red-100 text-red-700',
  ReturnedToStore: 'bg-orange-100 text-orange-700',
  Cancelled: 'bg-gray-200 text-gray-600',
};

// Màu vạch nhấn bên trái card đơn, cùng hệ màu với badge.
export const STATUS_ACCENT: Record<ShipmentStatus, string> = {
  Pending: 'bg-amber-400',
  Assigned: 'bg-blue-400',
  PickedUp: 'bg-indigo-400',
  OutForDelivery: 'bg-purple-400',
  Delivered: 'bg-green-500',
  Failed: 'bg-red-400',
  ReturnedToStore: 'bg-orange-400',
  Cancelled: 'bg-gray-300',
};
