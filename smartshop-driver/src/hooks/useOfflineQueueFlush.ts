import { useEffect } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { deliveryService } from '../services/deliveryService';
import { offlineQueue } from '../utils/offlineQueue';

/**
 * Gửi lại các thao tác đã lưu khi mất mạng; clientEventId ở backend chống áp dụng 2 lần.
 * Tách khỏi DriverLayout để layout chỉ còn phần hiển thị.
 */
export function useOfflineQueueFlush() {
  const { t } = useTranslation('driver');

  useEffect(() => {
    let cancelled = false;

    const flush = async () => {
      const items = offlineQueue.all();
      if (items.length === 0) return;

      let sent = 0;
      for (const item of items) {
        try {
          await deliveryService.updateShipmentStatus(item.shipmentId, item.payload);
          offlineQueue.remove(item.clientEventId);
          sent += 1;
        } catch (err) {
          const status = (err as { response?: { status?: number } }).response?.status;
          // 4xx (trừ timeout/rate limit) = backend từ chối vĩnh viễn → bỏ khỏi queue;
          // lỗi mạng/5xx thì giữ lại và dừng, lần sau gửi tiếp.
          if (status && status >= 400 && status < 500 && status !== 408 && status !== 429) {
            offlineQueue.remove(item.clientEventId);
          } else {
            break;
          }
        }
      }

      if (!cancelled && sent > 0) toast.success(t('offlineSent', { count: sent }));
    };

    void flush();
    window.addEventListener('online', flush);
    return () => {
      cancelled = true;
      window.removeEventListener('online', flush);
    };
  }, [t]);
}
