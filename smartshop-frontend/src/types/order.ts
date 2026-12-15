export interface OrderItemComponentDto {
  productId: string;
  productName: string;
  productImageUrl: string | null;
  sizeId: string | null;
  sizeLabel: string | null;
  quantityPerCombo: number;
  totalQuantity: number;
  unitPriceSnapshot: number;
}

export interface OrderItemDto {
  itemType: 'Product' | 'Combo';
  productId: string | null;
  comboId: string | null;
  productName: string;
  productSlug: string | null;
  productImageUrl: string | null;
  quantity: number;
  unitPrice: number;
  subTotal: number;
  sizeId: string | null;
  sizeLabel: string | null;
  originalUnitPrice: number | null;
  components: OrderItemComponentDto[];
}

export type PaymentMethod = 'COD' | 'VNPay' | 'BankTransfer';
export type PaymentStatus = 'Pending' | 'Paid' | 'Failed' | 'Refunded';

export interface OrderDto {
  id: string;
  userId: string;
  userName: string;
  status: string;
  totalAmount: number;
  discountAmount?: number;
  originalAmount?: number;
  loyaltyPointsUsed?: number;
  shippingAddressId?: string;
  shippingAddress: string;
  shippingStreet?: string;
  shippingWardId?: number;
  shippingProvinceId?: number;
  shippingWardName?: string;
  shippingProvinceName?: string;
  notes: string | null;
  couponCode?: string | null;
  items: OrderItemDto[];
  createdAt: string;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  paidAt?: string | null;
  vnpayTransactionId?: string | null;
}

export interface PlaceOrderRequest {
  addressId: string;
  notes?: string;
  couponCode?: string;
  paymentMethod?: PaymentMethod;
  storeId?: string;
  usePoints?: number;
}

export interface AddressDto {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  street: string;
  isDefault: boolean;
  createdAt: string;
  provinceId?: number;
  wardId?: number;
  provinceName?: string;
  wardName?: string;
}

export const ORDER_STATUSES = [
  { value: 1, label: 'Chờ xác nhận', key: 'Pending',    color: 'bg-yellow-100 text-yellow-700' },
  { value: 2, label: 'Đã xác nhận',  key: 'Confirmed',  color: 'bg-blue-100 text-blue-700'    },
  { value: 3, label: 'Đang xử lý',   key: 'Processing', color: 'bg-purple-100 text-purple-700'},
  { value: 4, label: 'Đang giao',    key: 'Shipped',    color: 'bg-indigo-100 text-indigo-700'},
  { value: 5, label: 'Đã giao',      key: 'Delivered',  color: 'bg-green-100 text-green-700'  },
  { value: 6, label: 'Đã hủy',       key: 'Cancelled',  color: 'bg-red-100 text-red-700'      },
  { value: 7, label: 'Hoàn tiền',    key: 'Refunded',   color: 'bg-gray-100 text-gray-700'    },
  { value: 8, label: 'Đã trả hàng',  key: 'Returned',   color: 'bg-orange-100 text-orange-700'},
] as const;

export type OrderStatusValue = (typeof ORDER_STATUSES)[number]['value'];

/**
 * Chuẩn hóa status từ API (có thể là enum name, số, hoặc label cũ).
 * Trả undefined khi không nhận diện được - KHÔNG mặc định về Pending,
 * vì như vậy đơn Returned/Refunded sẽ bị hiển thị nhầm thành "Chờ xác nhận".
 */
export function resolveOrderStatus(status: string | number): OrderStatusValue | undefined {
  if (typeof status === 'number') {
    return ORDER_STATUSES.find((s) => s.value === status)?.value;
  }
  const n = Number(status);
  return (
    ORDER_STATUSES.find((s) => s.key === status)?.value ??
    ORDER_STATUSES.find((s) => s.label === status)?.value ??
    (!Number.isNaN(n) ? ORDER_STATUSES.find((s) => s.value === n)?.value : undefined)
  );
}

export function getOrderStatusInfo(status: string | number) {
  const value = resolveOrderStatus(status);
  return value === undefined ? undefined : ORDER_STATUSES.find((s) => s.value === value);
}

export interface BulkActionResult {
  succeeded: number;
  failed: number;
  errors: { itemId: string; message: string }[];
}

export interface OrderTimelineEventDto {
  id: string;
  occurredAt: string;
  eventType: 'Created' | 'StatusChanged' | 'Refunded' | 'ReturnRequested' | 'ReturnApproved' | 'ReturnRejected';
  title: string;           // deprecated — dùng titleKey
  titleKey: string;        // i18n key
  fromStatus?: string;     // cho StatusChanged
  toStatus?: string;       // cho StatusChanged
  isAdminActor: boolean;
  description?: string;
  actorName?: string;      // deprecated — dùng isAdminActor
  amount?: number;
}

export interface AdminRefundOrderRequest {
  refundNote?: string;
}

export interface AdminPartialRefundOrderRequest {
  selectedItemIds: string[];
  refundNote?: string;
}
