import type { UpdateShipmentStatusRequest } from '../types/delivery';

/**
 * Hàng đợi thao tác đổi trạng thái khi mất mạng. Mỗi mục có clientEventId do client sinh;
 * backend dedupe theo id này nên gửi lại nhiều lần cũng chỉ áp dụng 1 lần.
 */
export interface QueuedStatusUpdate {
  clientEventId: string;
  shipmentId: string;
  payload: UpdateShipmentStatusRequest;
  queuedAt: string;
}

const STORAGE_KEY = 'smartshop-driver-offline-queue';

const read = (): QueuedStatusUpdate[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as QueuedStatusUpdate[]) : [];
  } catch {
    return [];
  }
};

const write = (items: QueuedStatusUpdate[]) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
};

export const offlineQueue = {
  all: read,

  enqueue: (item: Omit<QueuedStatusUpdate, 'queuedAt'>) => {
    const items = read();
    if (items.some((i) => i.clientEventId === item.clientEventId)) return;
    items.push({ ...item, queuedAt: new Date().toISOString() });
    write(items);
  },

  remove: (clientEventId: string) => {
    write(read().filter((i) => i.clientEventId !== clientEventId));
  },

  clear: () => write([]),
};
