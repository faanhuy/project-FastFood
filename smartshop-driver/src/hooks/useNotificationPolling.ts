import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../store/authStore';
import { useNotificationStore } from '../store/notificationStore';
import { parseNotificationParams } from '../utils/notificationParams';

const POLL_INTERVAL_MS = 30_000;

/**
 * Poll thông báo của tài xế mỗi 30s (và khi quay lại tab) để cập nhật chuông,
 * hiện toast + browser notification khi có thông báo mới. Polling thay vì SignalR
 * để driver app không phải thêm dependency realtime.
 */
export function useNotificationPolling() {
  const { t } = useTranslation('driver');
  const accessToken = useAuthStore((s) => s.accessToken);
  const fetchNotifications = useNotificationStore((s) => s.fetchNotifications);
  const previousUnread = useRef<number | null>(null);

  useEffect(() => {
    if (!accessToken) {
      previousUnread.current = null;
      return;
    }

    let cancelled = false;

    const tick = async () => {
      if (document.visibilityState === 'hidden') return;

      await fetchNotifications();
      if (cancelled) return;

      const { items, unreadCount } = useNotificationStore.getState();
      if (previousUnread.current !== null && unreadCount > previousUnread.current) {
        const latest = items.find((item) => !item.isRead);
        if (latest) {
          const title = t(latest.titleKey);
          const body = t(latest.messageKey, parseNotificationParams(latest.paramsJson));
          toast(body, { icon: '🔔', duration: 5000 });
          showBrowserNotification(title, body);
        }
      }
      previousUnread.current = unreadCount;
    };

    void tick();
    const timer = window.setInterval(() => void tick(), POLL_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
    };
  }, [accessToken, fetchNotifications, t]);
}

// Chỉ hoạt động khi app đang mở và user đã cấp quyền; push nền cần service worker + VAPID.
function showBrowserNotification(title: string, body: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;

  try {
    new Notification(title, { body, icon: '/favicon.svg', tag: 'smartshop-driver' });
  } catch {
    // Một số trình duyệt mobile chặn Notification constructor; toast vẫn hiển thị.
  }
}
