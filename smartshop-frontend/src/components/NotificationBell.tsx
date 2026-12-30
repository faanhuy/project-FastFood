import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { notificationService } from '@/services/notificationService';
import type { Notification } from '@/types/notification';
import { useNotificationStore } from '@/store/notificationStore';
import { localizeNotification } from '@/utils/localizeNotification';
import PortalDropdown from './PortalDropdown';

type Translate = (key: string, options?: Record<string, unknown>) => string;

function formatRelativeTime(isoString: string, t: Translate): string {
  const normalized = isoString.endsWith('Z') ? isoString : isoString + 'Z';
  const diff = Date.now() - new Date(normalized).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return t('justNow');
  if (minutes < 60) return t('minutesAgo', { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('hoursAgo', { count: hours });
  return t('daysAgo', { count: Math.floor(hours / 24) });
}

export default function NotificationBell() {
  const { t } = useTranslation('common');
  const { t: tOrder } = useTranslation('order');
  const { t: tToast } = useTranslation('toast');
  const navigate = useNavigate();
  const { notifications, markOneRead, markAllRead, removeOne, removeAll } = useNotificationStore();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleNotificationClick = async (notification: Notification) => {
    if (!notification.isRead) {
      try {
        await notificationService.markAsRead(notification.id);
        markOneRead(notification.id);
      } catch {
        toast.error(tToast('genericError'));
      }
    }
    setOpen(false);
    if (notification.orderId) navigate(`/orders/${notification.orderId}`);
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      markAllRead();
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(message ?? tToast('genericError'));
    }
  };

  const handleDeleteOne = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    try {
      await notificationService.deleteOne(id);
      removeOne(id);
    } catch {
      toast.error(tToast('genericError'));
    }
  };

  const handleMarkOneRead = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    try {
      await notificationService.markAsRead(id);
      markOneRead(id);
    } catch {
      toast.error(tToast('genericError'));
    }
  };

  const handleDeleteAll = async () => {
    try {
      await notificationService.deleteAll();
      removeAll();
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(message ?? tToast('genericError'));
    }
  };

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t('notifications')}
        className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10 sm:w-10"
        title={t('notifications')}
      >
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-0.5 text-[10px] font-bold leading-none text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      <PortalDropdown
        open={open}
        anchorRef={triggerRef}
        onClose={() => setOpen(false)}
        onEscape={() => {
          setOpen(false);
          triggerRef.current?.focus();
        }}
        align="right"
        className="w-[min(20rem,calc(100vw-1.5rem))] rounded-xl border border-gray-100 bg-white shadow-lg"
        aria-label={t('notifications')}
      >
        <div className="flex max-h-[min(26rem,calc(100vh-6rem))] flex-col">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <span className="text-sm font-semibold text-gray-800">{t('notifications')}</span>
            {unreadCount > 0 && (
              <span className="text-xs font-medium text-rose-600">{unreadCount} {t('unread')}</span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-gray-400">
                {t('noNotifications')}
              </div>
            ) : (
              notifications.map((n) => {
                const { title, message } = localizeNotification(t, tOrder, n);
                return (
                  <div
                    key={n.id}
                    className={`group relative border-b border-gray-50 transition-colors ${
                      !n.isRead ? 'bg-rose-50 hover:bg-rose-100/60' : 'hover:bg-gray-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleNotificationClick(n)}
                      className="w-full px-4 py-3 pr-20 text-left"
                    >
                      <div className="flex items-start gap-2">
                        {!n.isRead && (
                          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-rose-500" />
                        )}
                        <div className={!n.isRead ? '' : 'pl-4'}>
                          <p className="line-clamp-1 text-sm font-medium text-gray-800">{title}</p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-gray-500">
                            {message}
                          </p>
                          <p className="mt-1 text-[11px] text-gray-400">{formatRelativeTime(n.createdAt, t as Translate)}</p>
                        </div>
                      </div>
                    </button>

                    {/* Action buttons — always visible for unread, hover-only for delete */}
                    <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={(e) => handleMarkOneRead(e, n.id)}
                          title={t('confirm', { ns: 'common' })}
                          aria-label={t('confirm', { ns: 'common' })}
                          className="rounded-md p-1.5 text-green-500 transition-colors hover:bg-green-50 hover:text-green-700"
                        >
                          <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => handleDeleteOne(e, n.id)}
                        title={t('deleteNotification')}
                        aria-label={t('deleteNotification')}
                        className="rounded-md p-1.5 text-gray-300 opacity-0 transition-colors hover:bg-red-50 hover:text-red-600 group-hover:opacity-100"
                      >
                        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6l-1 14H6L5 6" />
                          <path d="M10 11v6M14 11v6" />
                          <path d="M9 6V4h6v2" />
                        </svg>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {notifications.length > 0 && (
            <div className="flex items-center gap-2 border-t border-gray-100 px-4 py-2.5">
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="flex-1 rounded-md py-1 text-center text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 hover:text-rose-700"
              >
                {t('markAllRead')}
              </button>
              <button
                type="button"
                onClick={handleDeleteAll}
                className="flex-1 rounded-md py-1 text-center text-xs font-medium text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-700"
              >
                {t('delete', { ns: 'common' })}
              </button>
            </div>
          )}
        </div>
      </PortalDropdown>
    </div>
  );
}
