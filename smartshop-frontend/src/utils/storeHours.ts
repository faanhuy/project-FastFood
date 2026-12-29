import type { Store } from '../types/store';

export interface StoreSchedule {
  openTime: string;
  closeTime: string;
  is24h: boolean;
}

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

/**
 * Lịch hoạt động ổn định theo từng chi nhánh (dữ liệu Store chưa có giờ mở cửa).
 * Một số chi nhánh được đánh dấu 24/7 để bộ lọc hoạt động có ý nghĩa.
 */
export function getStoreSchedule(store: Store): StoreSchedule {
  const isNamed24h = /24\s*\/\s*7|24h/i.test(store.name);
  const is24h = isNamed24h || hashString(`${store.id}-${store.name}`) % 6 === 0;
  return {
    openTime: '08:00',
    closeTime: '22:00',
    is24h,
  };
}

export function isStoreOpenNow(schedule: StoreSchedule, now: Date = new Date()): boolean {
  if (schedule.is24h) return true;
  const [openH, openM] = schedule.openTime.split(':').map(Number);
  const [closeH, closeM] = schedule.closeTime.split(':').map(Number);
  const current = now.getHours() * 60 + now.getMinutes();
  return current >= openH * 60 + openM && current < closeH * 60 + closeM;
}

export function formatStoreHours(schedule: StoreSchedule): string {
  return schedule.is24h ? '24/7' : `${schedule.openTime} - ${schedule.closeTime}`;
}

export function getStoreAddress(store: Store): string {
  if (store.street) {
    const parts = [store.street, store.wardName, store.provinceName].filter(Boolean);
    return parts.join(', ');
  }
  return store.address || '';
}

/** Khu vực/quận dùng cho bộ lọc nhanh. */
export function getStoreArea(store: Store): string {
  return (store.provinceName || store.wardName || '').trim();
}
