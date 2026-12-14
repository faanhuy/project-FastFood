import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FiBell, FiDollarSign, FiInbox, FiPackage, FiUser } from 'react-icons/fi';
import { useAuthStore } from '../store/authStore';
import { useNotificationStore } from '../store/notificationStore';
import { useOfflineQueueFlush } from '../hooks/useOfflineQueueFlush';
import { useNotificationPolling } from '../hooks/useNotificationPolling';

const navItems = [
  { to: '/', labelKey: 'navShipments', icon: FiPackage, end: true },
  { to: '/available', labelKey: 'navAvailable', icon: FiInbox, end: false },
  { to: '/cod', labelKey: 'navCod', icon: FiDollarSign, end: false },
  { to: '/profile', labelKey: 'navProfile', icon: FiUser, end: false },
] as const;

export default function DriverLayout() {
  const { t } = useTranslation('driver');
  const user = useAuthStore((s) => s.user);
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  useOfflineQueueFlush();
  useNotificationPolling();

  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  const displayName = user ? `${user.firstName} ${user.lastName}`.trim() : '';

  return (
    <div className="flex min-h-dvh flex-col bg-surface-muted">
      <header className="sticky top-0 z-10 border-b border-border bg-surface/95 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-sm font-bold text-on-primary">
            S
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-text">
              {displayName ? t('greeting', { name: displayName }) : t('common:appName')}
            </p>
            <p className="text-[11px] text-text-muted">{t('common:appName')}</p>
          </div>
          <Link
            to="/notifications"
            aria-label={t('notificationsOpen')}
            className="relative ml-auto flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-muted text-text-muted ring-1 ring-border active:bg-primary-soft"
          >
            <FiBell size={17} aria-hidden />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-4 text-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </Link>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
              online
                ? 'bg-green-50 text-green-700 ring-1 ring-green-200'
                : 'bg-gray-100 text-gray-500 ring-1 ring-gray-200'
            }`}
          >
            <span
              className={`size-1.5 rounded-full ${online ? 'bg-green-500' : 'bg-gray-400'}`}
              aria-hidden
            />
            {online ? t('online') : t('offline')}
          </span>
        </div>
      </header>

      <main className="flex-1 px-4 py-4 pb-[calc(5rem+env(safe-area-inset-bottom))]">
        <Outlet />
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]">
        <ul className="grid grid-cols-4">
          {navItems.map(({ to, labelKey, icon: Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium"
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                        isActive ? 'bg-primary-soft text-primary' : 'text-text-muted'
                      }`}
                    >
                      <Icon size={20} aria-hidden />
                    </span>
                    <span className={isActive ? 'text-primary' : 'text-text-muted'}>
                      {t(labelKey)}
                    </span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
