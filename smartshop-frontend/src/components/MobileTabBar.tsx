import { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  FiHome,
  FiZap,
  FiShoppingCart,
  FiPackage,
  FiUser,
} from 'react-icons/fi';
import type { IconType } from 'react-icons';
import { useAuthStore } from '../store/authStore';
import { useBadgeCountsStore } from '../store/useBadgeCountsStore';
import { Badge } from './ui';

interface TabItem {
  to: string;
  label: string;
  icon: IconType;
  count?: number;
}

const CountBubble = ({ count }: { count: number }) => (
  <Badge
    variant="notification"
    size="sm"
    className="absolute -top-1 left-1/2 ml-1 min-w-4 h-4 justify-center px-0.5 py-0 leading-none"
  >
    {count > 99 ? '99+' : count}
  </Badge>
);

/** Thanh điều hướng cố định dưới màn hình, chỉ hiện trên mobile. */
export default function MobileTabBar() {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuthStore();
  const cartCount = useBadgeCountsStore((s) => s.cartCount);
  const orderCount = useBadgeCountsStore((s) => s.orderCount);

  // Chừa chỗ dưới cùng để thanh tab không che nội dung trang.
  useEffect(() => {
    document.body.classList.add('has-mobile-tabbar');
    return () => document.body.classList.remove('has-mobile-tabbar');
  }, []);

  const items: TabItem[] = [
    { to: '/products', label: t('products', { ns: 'product' }), icon: FiHome },
    { to: '/flash-sales', label: t('flashSales', { ns: 'common' }), icon: FiZap },
    { to: '/cart', label: t('cart', { ns: 'common' }), icon: FiShoppingCart, count: cartCount },
    { to: '/orders', label: t('orders', { ns: 'common' }), icon: FiPackage, count: orderCount },
    {
      to: isAuthenticated ? '/profile' : '/login',
      label: t('myAccount', { ns: 'common' }),
      icon: FiUser,
    },
  ];

  return (
    <nav
      aria-label={t('mainNavigation', { ns: 'common' })}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white/95 backdrop-blur-md sm:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <ul className="flex items-stretch">
        {items.map(({ to, label, icon: Icon, count }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              className={({ isActive }) =>
                [
                  'relative flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  isActive ? 'text-rose-600' : 'text-gray-500 hover:text-rose-500',
                ].join(' ')
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-rose-500"
                    />
                  )}
                  <span className="relative">
                    <Icon size={20} aria-hidden="true" />
                    {count ? <CountBubble count={count} /> : null}
                  </span>
                  <span className="max-w-full truncate px-1">{label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
