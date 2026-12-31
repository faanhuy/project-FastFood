import { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FiHome, FiZap, FiShoppingBag, FiShoppingCart, FiUser } from 'react-icons/fi';
import type { IconType } from 'react-icons';
import { useAuthStore } from '../store/authStore';
import { useBadgeCountsStore } from '../store/useBadgeCountsStore';
import { useFlashSaleStore } from '../store/useFlashSaleStore';
import { useMobileUiStore } from '../store/useMobileUiStore';
import { Badge } from './ui';

interface TabItem {
  key: string;
  to: string;
  label: string;
  icon: IconType;
  count?: number;
  dataAttr?: string;
  onClick?: (e: React.MouseEvent) => void;
}

const CountBubble = ({ count }: { count: number }) => (
  <Badge
    variant="notification"
    size="sm"
    className="absolute -right-2 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center px-1 py-0 text-[10px] leading-none"
  >
    {count > 9 ? '9+' : count}
  </Badge>
);

const HIDDEN_PREFIXES = ['/login', '/register', '/verify-email'];

/** Thanh điều hướng cố định dưới màn hình, chỉ hiện trên mobile (<768px). */
export default function MobileTabBar() {
  const { t } = useTranslation();
  const location = useLocation();
  const { isAuthenticated } = useAuthStore();
  const cartCount = useBadgeCountsStore((s) => s.cartCount);
  const searchOpen = useMobileUiStore((s) => s.searchOpen);
  const openAccountSheet = useMobileUiStore((s) => s.openAccountSheet);
  const accountSheetOpen = useMobileUiStore((s) => s.accountSheetOpen);
  const flashSaleMap = useFlashSaleStore((s) => s.flashSaleMap);
  const fetchFlashSalesIfStale = useFlashSaleStore((s) => s.fetchIfStale);
  const hasActiveFlashSales = Object.keys(flashSaleMap).length > 0;

  useEffect(() => {
    fetchFlashSalesIfStale().catch(() => {});
  }, [fetchFlashSalesIfStale]);

  const hidden = searchOpen || HIDDEN_PREFIXES.some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`));

  // Chừa chỗ dưới cùng để thanh tab không che nội dung trang.
  useEffect(() => {
    if (hidden) {
      document.body.classList.remove('has-mobile-tabbar');
      return;
    }
    document.body.classList.add('has-mobile-tabbar');
    return () => document.body.classList.remove('has-mobile-tabbar');
  }, [hidden]);

  const items: TabItem[] = [
    { key: 'home', to: '/', label: t('home', { ns: 'common' }), icon: FiHome },
    { key: 'products', to: '/products', label: t('menuTab', { ns: 'common', defaultValue: 'Thực đơn' }), icon: FiShoppingBag },
    ...(hasActiveFlashSales
      ? [{ key: 'flash', to: '/flash-sales', label: t('flashSaleShort', { ns: 'common', defaultValue: 'Flash Sale' }), icon: FiZap }]
      : []),
    { key: 'cart', to: '/cart', label: t('cart', { ns: 'common' }), icon: FiShoppingCart, count: cartCount, dataAttr: 'cart-target-mobile' },
    {
      key: 'account',
      to: isAuthenticated ? '/profile' : '/login',
      label: t('account', { ns: 'common', defaultValue: 'Tài khoản' }),
      icon: FiUser,
      onClick: (e) => {
        e.preventDefault();
        openAccountSheet();
      },
    },
  ];

  if (hidden) return null;

  return (
    <nav
      aria-label={t('mainNavigation', { ns: 'common' })}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur-md md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <ul className="mx-auto flex h-[60px] max-w-lg items-stretch px-1">
        {items.map(({ key, to, label, icon: Icon, count, dataAttr, onClick }) => (
          <li key={key} className="flex min-w-0 flex-1">
            <NavLink
              to={to}
              data-cart-target={dataAttr ? dataAttr : undefined}
              onClick={onClick}
              className={({ isActive }) =>
                [
                  'relative mx-auto flex min-h-[44px] w-full max-w-[96px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[11px] font-medium leading-none transition-[transform,background-color,color] duration-150',
                  'active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  isActive && !onClick ? 'text-primary' : 'text-text-subtle hover:text-primary',
                ].join(' ')
              }
            >
              {({ isActive }) => {
                const active = (isActive && !onClick) || (key === 'account' && accountSheetOpen);
                return (
                  <>
                    <span
                      className={`relative flex h-8 w-10 items-center justify-center rounded-full transition-colors ${
                        active ? 'bg-primary-soft text-primary' : ''
                      }`}
                    >
                      <Icon size={22} aria-hidden="true" />
                      {count ? <CountBubble count={count} /> : null}
                    </span>
                    <span className="max-w-full truncate px-0.5">{label}</span>
                  </>
                );
              }}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
