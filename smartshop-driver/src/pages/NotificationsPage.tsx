import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import {
  FiAlertCircle,
  FiBell,
  FiCheck,
  FiCheckCircle,
  FiChevronRight,
  FiPackage,
  FiRefreshCw,
} from 'react-icons/fi';
import { useNotificationStore } from '../store/notificationStore';
import { formatRelative } from '../utils/format';
import { parseNotificationParams } from '../utils/notificationParams';

type PermissionState = NotificationPermission | 'unsupported';

function currentPermission(): PermissionState {
  return 'Notification' in window ? Notification.permission : 'unsupported';
}

export default function NotificationsPage() {
  const { t } = useTranslation('driver');
  const navigate = useNavigate();
  const { items, unreadCount, loading, error, fetchNotifications, markRead, markAllRead } =
    useNotificationStore();
  const [permission, setPermission] = useState<PermissionState>(currentPermission);

  useEffect(() => {
    void fetchNotifications();
  }, [fetchNotifications]);

  const requestPermission = async () => {
    if (!('Notification' in window)) return;
    const result = await Notification.requestPermission();
    setPermission(result);
  };

  const openNotification = async (id: string, shipmentId: string | null) => {
    try {
      await markRead(id);
    } catch {
      toast.error(t('notificationsMarkFailed'));
    }
    if (shipmentId) navigate(`/shipments/${shipmentId}`);
  };

  const handleMarkAll = async () => {
    try {
      await markAllRead();
    } catch {
      toast.error(t('notificationsMarkFailed'));
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-text">{t('notificationsTitle')}</h2>
          <p className="mt-0.5 text-xs text-text-muted">
            {t('notificationsUnread', { count: unreadCount })}
          </p>
        </div>
        <button
          type="button"
          onClick={handleMarkAll}
          disabled={unreadCount === 0}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-medium text-primary ring-1 ring-border transition-colors active:bg-primary-soft disabled:opacity-50"
        >
          <FiCheck size={13} aria-hidden />
          {t('notificationMarkAllRead')}
        </button>
      </div>

      {permission !== 'unsupported' && (
        <div className="flex items-center gap-2 rounded-2xl bg-white p-3 text-xs shadow-card ring-1 ring-border">
          <span
            className={`flex size-8 shrink-0 items-center justify-center rounded-full ${
              permission === 'granted'
                ? 'bg-green-50 text-green-600'
                : permission === 'denied'
                  ? 'bg-red-50 text-red-600'
                  : 'bg-primary-soft text-primary'
            }`}
          >
            <FiBell size={15} aria-hidden />
          </span>
          <p className="flex-1 text-text-muted">
            {permission === 'granted'
              ? t('notificationBrowserEnabled')
              : permission === 'denied'
                ? t('notificationBrowserBlocked')
                : t('notificationBrowserHint')}
          </p>
          {permission === 'default' && (
            <button
              type="button"
              onClick={() => void requestPermission()}
              className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-[11px] font-semibold text-on-primary"
            >
              {t('notificationEnableBrowser')}
            </button>
          )}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-white ring-1 ring-border" />
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-white py-12 text-text-muted ring-1 ring-border">
          <FiAlertCircle size={32} aria-hidden />
          <p className="text-sm">{t('notificationsLoadFailed')}</p>
          <button
            onClick={() => void fetchNotifications()}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-4 py-2 text-sm font-semibold text-primary ring-1 ring-primary/20"
          >
            <FiRefreshCw size={14} aria-hidden />
            {t('retryLoad')}
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl bg-white py-12 text-text-muted ring-1 ring-border">
          <FiBell size={32} aria-hidden />
          <p className="text-sm">{t('notificationsEmpty')}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => void openNotification(item.id, item.shipmentId)}
                className={`flex w-full items-start gap-3 rounded-2xl p-4 text-left shadow-card ring-1 transition-colors active:bg-surface-muted ${
                  item.isRead ? 'bg-white ring-border' : 'bg-primary-soft ring-primary/20'
                }`}
              >
                <span
                  className={`flex size-9 shrink-0 items-center justify-center rounded-full ${
                    item.isRead ? 'bg-surface-muted text-text-muted' : 'bg-primary text-on-primary'
                  }`}
                >
                  {item.shipmentId ? <FiPackage size={16} aria-hidden /> : <FiBell size={16} aria-hidden />}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-text">{t(item.titleKey)}</span>
                    {!item.isRead && <span className="size-1.5 shrink-0 rounded-full bg-primary" />}
                  </span>
                  <span className="mt-0.5 block text-xs text-text-muted">
                    {t(item.messageKey, parseNotificationParams(item.paramsJson))}
                  </span>
                  <span className="mt-1 block text-[11px] text-text-muted">
                    {formatRelative(item.createdAt)}
                  </span>
                </span>

                {item.shipmentId ? (
                  <FiChevronRight className="mt-2 shrink-0 text-text-muted" aria-hidden />
                ) : (
                  <FiCheckCircle className="mt-2 shrink-0 text-text-muted" aria-hidden />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
