import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  FiShoppingCart, FiPackage, FiLogOut, FiGrid,
  FiUser, FiHeart, FiMapPin, FiChevronDown, FiCheck, FiZap,
} from 'react-icons/fi';
import { useAuthStore } from '../store/authStore';
import { logoutUser } from '../services/authService';
import { cartService } from '../services/cartService';
import { orderService } from '../services/orderService';
import { useWishlistStore } from '../store/useWishlistStore';
import { useStoreSelectionStore } from '../store/useStoreSelectionStore';
import { useBadgeCountsStore } from '../store/useBadgeCountsStore';
import NotificationBell from './NotificationBell';
import LanguageSwitcher from './LanguageSwitcher';
import AccountMenu from './AccountMenu';
import MobileTabBar from './MobileTabBar';
import { Badge, buttonClasses } from './ui';

interface NavbarProps {
  children?: React.ReactNode; // slot cho search bar (ProductListPage)
}

const iconLinkClass =
  'relative p-2 rounded-full text-gray-500 hover:text-rose-600 hover:bg-rose-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export default function Navbar({ children }: NavbarProps) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { isAuthenticated, user, cartVersion } = useAuthStore();
  const wishlistCount = useWishlistStore((s) => s.productIds.size);
  const cartCount = useBadgeCountsStore((s) => s.cartCount);
  const orderCount = useBadgeCountsStore((s) => s.orderCount);
  const setCartCount = useBadgeCountsStore((s) => s.setCartCount);
  const setOrderCount = useBadgeCountsStore((s) => s.setOrderCount);
  const resetBadgeCounts = useBadgeCountsStore((s) => s.reset);

  // Store selection
  const { stores, selectedStore, setSelectedStore, fetchStores } = useStoreSelectionStore();
  const [storeDropdownOpen, setStoreDropdownOpen] = useState(false);
  const storeDropdownRef = useRef<HTMLDivElement>(null);

  const activeStores = stores.filter((s) => s.isActive !== false);

  useEffect(() => {
    if (stores.length === 0) fetchStores().catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!storeDropdownOpen) return;
    const handler = (e: MouseEvent) => {
      if (storeDropdownRef.current && !storeDropdownRef.current.contains(e.target as Node)) {
        setStoreDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [storeDropdownOpen]);

  // Close dropdown when pressing Escape
  useEffect(() => {
    if (!storeDropdownOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStoreDropdownOpen(false);
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [storeDropdownOpen]);

  useEffect(() => {
    if (!isAuthenticated) {
      resetBadgeCounts();
      return;
    }
    cartService.getCart()
      .then((cart) => setCartCount(cart.items.reduce((s, i) => s + i.quantity, 0)))
      .catch(() => setCartCount(0));
  }, [isAuthenticated, cartVersion, resetBadgeCounts, setCartCount]);

  useEffect(() => {
    if (!isAuthenticated) return;
    // Badge chỉ đếm đơn còn phải theo dõi, không phải tổng số đơn vĩnh viễn.
    orderService.getMyOrders(1, 1, { activeOnly: true })
      .then((r) => setOrderCount(r.totalCount))
      .catch(() => setOrderCount(0));
  }, [isAuthenticated, setOrderCount]);

  const handleLogout = () => {
    resetBadgeCounts();
    logoutUser();
    navigate('/login');
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-t-4 border-gray-100 border-t-rose-500 bg-white/90 shadow-sm backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:flex-nowrap sm:gap-4">
          {/* Logo */}
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <defs>
                <linearGradient id="hLogoGrad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fb7185" />
                  <stop offset="100%" stopColor="#f97316" />
                </linearGradient>
              </defs>
              <rect width="40" height="40" rx="14" fill="url(#hLogoGrad)" />
              <line x1="11" y1="9" x2="11" y2="31" stroke="white" strokeWidth="5" strokeLinecap="round" strokeOpacity="0.95" />
              <line x1="29" y1="9" x2="29" y2="31" stroke="white" strokeWidth="5" strokeLinecap="round" strokeOpacity="0.95" />
              <path d="M13.5 20 Q20 13.5 26.5 20" stroke="white" strokeWidth="3" strokeLinecap="round" fill="none" strokeOpacity="0.95" />
              <path d="M13 21.5 Q16 20 19.5 21.5 Q23 20 26.5 21.5" stroke="#86efac" strokeWidth="1.5" strokeLinecap="round" fill="none" opacity="0.85" />
              <line x1="13" y1="23.5" x2="27" y2="23.5" stroke="#fcd34d" strokeWidth="3" strokeLinecap="round" />
              <line x1="13.5" y1="26" x2="26.5" y2="26" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeOpacity="0.9" />
            </svg>
            <div className="flex flex-col">
              <span className="text-lg font-extrabold leading-tight tracking-tight text-rose-600">SmartShop</span>
              <span className="hidden text-[10px] leading-none text-gray-400 sm:block">Fast food — Same day delivery</span>
            </div>
          </Link>

          {/* Flash Sales link */}
          <Link
            to="/flash-sales"
            className="hidden shrink-0 items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-1.5 text-sm font-semibold text-orange-600 transition-colors hover:bg-orange-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex"
          >
            <FiZap size={13} aria-hidden="true" />
            {t('flashSales', { ns: 'common' })}
          </Link>

          {/* Store picker */}
          <div ref={storeDropdownRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setStoreDropdownOpen((o) => !o)}
              aria-haspopup="true"
              aria-expanded={storeDropdownOpen}
              aria-label={selectedStore ? selectedStore.name : t('selectBranch', { ns: 'common' })}
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-3 ${
                selectedStore
                  ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                  : 'border-gray-200 bg-gray-50 text-gray-500 hover:bg-gray-100'
              }`}
            >
              <FiMapPin size={13} aria-hidden="true" className={selectedStore ? 'text-rose-500' : 'text-gray-400'} />
              <span className="hidden max-w-[72px] truncate font-medium sm:inline sm:max-w-[120px]">
                {selectedStore ? selectedStore.name : t('selectBranch', { ns: 'common' })}
              </span>
              <FiChevronDown
                size={13}
                aria-hidden="true"
                className={`transition-transform ${storeDropdownOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {storeDropdownOpen && (
              <div className="absolute left-0 top-full z-50 mt-2 w-64 rounded-xl border border-gray-100 bg-white py-1 shadow-lg">
                <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                  {t('selectBranch', { ns: 'common' })}
                </p>
                {activeStores.length === 0 ? (
                  <p className="px-3 py-3 text-center text-sm text-gray-400">{t('noBranches', { ns: 'common' })}</p>
                ) : (
                  activeStores.map((store) => {
                    const isSelected = selectedStore?.id === store.id;
                    return (
                      <button
                        key={store.id}
                        type="button"
                        onClick={() => {
                          setSelectedStore(store);
                          setStoreDropdownOpen(false);
                        }}
                        className={`flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-gray-50 ${
                          isSelected ? 'bg-rose-50' : ''
                        }`}
                      >
                        <FiMapPin
                          size={14}
                          aria-hidden="true"
                          className={`mt-0.5 shrink-0 ${isSelected ? 'text-rose-500' : 'text-gray-300'}`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className={`truncate text-sm font-medium ${isSelected ? 'text-rose-700' : 'text-gray-800'}`}>
                            {store.name}
                          </p>
                          {(store.street || store.address) && (
                            <p className="mt-0.5 truncate text-xs text-gray-400">
                              {store.street
                                ? `${store.street}, ${store.wardName ?? ''}, ${store.provinceName ?? ''}`
                                : store.address}
                            </p>
                          )}
                        </div>
                        {isSelected && <FiCheck size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-rose-500" />}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Center slot (search bar, etc.) */}
          {children && (
            <div className="order-last w-full min-w-0 sm:order-none sm:max-w-xl sm:flex-1">
              {children}
            </div>
          )}

          {/* Right — auth actions */}
          <div className="flex shrink-0 items-center gap-1">
            <div className="hidden sm:block">
              <LanguageSwitcher />
            </div>

            {isAuthenticated ? (
              <>
                {/* Mobile: gom lối tắt cá nhân vào menu tài khoản (thanh tab lo phần điều hướng) */}
                <div className="sm:hidden">
                  <AccountMenu />
                </div>

                <Link
                  to="/profile"
                  title={t('profile', { ns: 'auth' })}
                  className="mr-1 hidden items-center gap-1.5 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                    {user?.firstName?.charAt(0)?.toUpperCase() ?? <FiUser size={10} aria-hidden="true" />}
                  </span>
                  {user?.firstName}
                </Link>

                <Link
                  to="/wishlist"
                  title={t('wishlist', { ns: 'product' })}
                  className={`${iconLinkClass} hidden sm:flex`}
                >
                  <FiHeart size={19} aria-hidden="true" />
                  {wishlistCount > 0 && (
                    <Badge
                      variant="notification"
                      size="sm"
                      className="absolute right-0.5 top-0.5 h-4 min-w-4 justify-center px-0.5 py-0 leading-none"
                    >
                      {wishlistCount > 99 ? '99+' : wishlistCount}
                    </Badge>
                  )}
                </Link>

                <NotificationBell />

                <Link
                  to="/cart"
                  title={t('cart', { ns: 'common' })}
                  className={`${iconLinkClass} hidden sm:flex`}
                >
                  <FiShoppingCart size={19} aria-hidden="true" />
                  {cartCount > 0 && (
                    <Badge
                      variant="notification"
                      size="sm"
                      className="absolute right-0.5 top-0.5 h-4 min-w-4 justify-center px-0.5 py-0 leading-none"
                    >
                      {cartCount > 99 ? '99+' : cartCount}
                    </Badge>
                  )}
                </Link>

                <Link
                  to="/orders"
                  title={t('orders', { ns: 'common' })}
                  className={`${iconLinkClass} hidden sm:flex`}
                >
                  <FiPackage size={19} aria-hidden="true" />
                  {orderCount > 0 && (
                    <Badge
                      variant="notification"
                      size="sm"
                      className="absolute right-0.5 top-0.5 h-4 min-w-4 justify-center px-0.5 py-0 leading-none"
                    >
                      {orderCount > 99 ? '99+' : orderCount}
                    </Badge>
                  )}
                </Link>

                {user?.role === 'Admin' && (
                  <Link
                    to="/admin"
                    title={t('adminPanel', { ns: 'auth' })}
                    className={`${iconLinkClass} hidden sm:flex`}
                  >
                    <FiGrid size={18} aria-hidden="true" />
                  </Link>
                )}

                <button
                  type="button"
                  onClick={handleLogout}
                  title={t('logoutTitle', { ns: 'auth' })}
                  aria-label={t('logoutTitle', { ns: 'auth' })}
                  className="hidden rounded-full p-2 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex"
                >
                  <FiLogOut size={19} aria-hidden="true" />
                </button>
              </>
            ) : (
              <div className="hidden items-center gap-1 sm:flex">
                <Link to="/login" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
                  {t('login', { ns: 'auth' })}
                </Link>
                <Link to="/register" className={buttonClasses({ variant: 'primary', size: 'sm' })}>
                  {t('register', { ns: 'auth' })}
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <MobileTabBar />
    </>
  );
}
