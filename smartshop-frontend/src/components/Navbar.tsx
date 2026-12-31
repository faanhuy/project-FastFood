import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  FiShoppingCart, FiPackage, FiLogOut, FiGrid,
  FiUser, FiHeart, FiMapPin, FiChevronDown, FiCheck, FiZap, FiSun, FiMoon,
  FiSearch, FiX, FiCpu,
} from 'react-icons/fi';
import { useAuthStore } from '../store/authStore';
import { useTheme } from '../hooks/useTheme';
import { logoutUser } from '../services/authService';
import { cartService } from '../services/cartService';
import { orderService } from '../services/orderService';
import { useWishlistStore } from '../store/useWishlistStore';
import { useStoreSelectionStore } from '../store/useStoreSelectionStore';
import { useBadgeCountsStore } from '../store/useBadgeCountsStore';
import { useFlashSaleStore } from '../store/useFlashSaleStore';
import { useMobileUiStore } from '../store/useMobileUiStore';
import { useScrollHideController, useScrollHideLock } from '../hooks/useScrollHide';
import NotificationBell from './NotificationBell';
import LanguageSwitcher from './LanguageSwitcher';
import MobileTabBar from './MobileTabBar';
import AccountSheet from './AccountSheet';
import PortalDropdown from './PortalDropdown';
import AISearchBar from './AISearchBar';
import { Badge, buttonClasses } from './ui';

interface NavbarProps {
  children?: React.ReactNode; // slot cho search bar (desktop / ProductListPage)
}

const iconLinkClass =
  'relative hidden h-10 w-10 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:inline-flex';

export default function Navbar({ children }: NavbarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const { isAuthenticated, user, cartVersion } = useAuthStore();
  const { isDark, toggle: toggleTheme } = useTheme();
  const wishlistCount = useWishlistStore((s) => s.productIds.size);
  const cartCount = useBadgeCountsStore((s) => s.cartCount);
  const orderCount = useBadgeCountsStore((s) => s.orderCount);
  const setCartCount = useBadgeCountsStore((s) => s.setCartCount);
  const setOrderCount = useBadgeCountsStore((s) => s.setOrderCount);
  const resetBadgeCounts = useBadgeCountsStore((s) => s.reset);
  const flashSaleMap = useFlashSaleStore((s) => s.flashSaleMap);
  const fetchFlashSalesIfStale = useFlashSaleStore((s) => s.fetchIfStale);
  const hasActiveFlashSales = Object.keys(flashSaleMap).length > 0;
  const [navSearch, setNavSearch] = useState('');

  // Mobile search overlay (global)
  const searchOpen = useMobileUiStore((s) => s.searchOpen);
  const openSearch = useMobileUiStore((s) => s.openSearch);
  const closeSearch = useMobileUiStore((s) => s.closeSearch);
  const [mobileSearchQuery, setMobileSearchQuery] = useState('');
  const [mobileAiMode, setMobileAiMode] = useState(false);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  // Store selection
  const { stores, selectedStore, setSelectedStore, fetchStores } = useStoreSelectionStore();
  const [storeDropdownOpen, setStoreDropdownOpen] = useState(false);
  const desktopStoreBtnRef = useRef<HTMLButtonElement>(null);
  const mobileStoreBtnRef = useRef<HTMLButtonElement>(null);
  const [storeAnchorKey, setStoreAnchorKey] = useState<'desktop' | 'mobile'>('desktop');
  const storeAnchorRef = storeAnchorKey === 'mobile' ? mobileStoreBtnRef : desktopStoreBtnRef;
  const storeAlign: 'right' | 'full-mobile' = storeAnchorKey === 'mobile' ? 'full-mobile' : 'right';

  // Ẩn/hiện theo hướng cuộn — dùng chung state với thanh tìm kiếm/lọc của trang /products.
  const headerHidden = useScrollHideController();
  // Đang mở overlay/dropdown của Header thì không tự ẩn.
  useScrollHideLock(searchOpen || storeDropdownOpen);

  // Đo chiều cao Header thật (đổi theo breakpoint) để thanh lọc đặt đúng `top` bên dưới.
  const headerRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const setHeaderHeight = useMobileUiStore.getState().setHeaderHeight;
    const update = () => setHeaderHeight(el.offsetHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const activeStores = stores.filter((s) => s.isActive !== false);

  useEffect(() => {
    if (stores.length === 0) fetchStores().catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    fetchFlashSalesIfStale().catch(() => {});
  }, [fetchFlashSalesIfStale]);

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
    // Badge chỉ đếm đơn cần theo dõi, không phải tổng số đơn vĩnh viễn.
    orderService.getMyOrders(1, 1, { activeOnly: true })
      .then((r) => setOrderCount(r.totalCount))
      .catch(() => setOrderCount(0));
  }, [isAuthenticated, setOrderCount]);

  useEffect(() => {
    if (!searchOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => mobileSearchInputRef.current?.focus(), 50);
    return () => {
      document.body.style.overflow = prev;
      window.clearTimeout(timer);
    };
  }, [searchOpen, storeDropdownOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeSearch();
        setMobileAiMode(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, closeSearch]);

  // Close overlays on route change
  const prevLocationRef = useRef(location.pathname + location.search);
  useEffect(() => {
    const next = location.pathname + location.search;
    if (prevLocationRef.current === next) return;
    prevLocationRef.current = next;
    closeSearch();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset local UI when route changes
    setMobileAiMode(false);
    setStoreDropdownOpen(false);
  }, [location.pathname, location.search, closeSearch]);

  const handleLogout = () => {
    resetBadgeCounts();
    logoutUser();
    navigate('/login');
  };

  const openStoreDropdown = useCallback((anchorKey: 'desktop' | 'mobile') => {
    setStoreAnchorKey(anchorKey);
    setStoreDropdownOpen((o) => !o);
  }, []);

  const closeStoreDropdown = useCallback(() => setStoreDropdownOpen(false), []);

  const submitMobileSearch = (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = mobileSearchQuery.trim();
    closeSearch();
    setMobileAiMode(false);
    navigate(q ? `/products?q=${encodeURIComponent(q)}` : '/products');
  };

  const storeDropdownContent = (
    <div className="w-full rounded-2xl border border-border bg-surface py-1.5 shadow-xl shadow-rose-900/5">
      <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-text-subtle">
        {t('selectBranch', { ns: 'common' })}
      </p>
      {activeStores.length === 0 ? (
        <p className="px-3 py-3 text-center text-sm text-text-subtle">{t('noBranches', { ns: 'common' })}</p>
      ) : (
        activeStores.map((store) => {
          const isSelected = selectedStore?.id === store.id;
          return (
            <button
              key={store.id}
              type="button"
              onClick={() => {
                setSelectedStore(store);
                closeStoreDropdown();
              }}
              className={`flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-surface-muted ${
                isSelected ? 'bg-primary-soft' : ''
              }`}
            >
              <FiMapPin
                size={14}
                aria-hidden="true"
                className={`mt-0.5 shrink-0 ${isSelected ? 'text-primary' : 'text-text-subtle'}`}
              />
              <div className="min-w-0 flex-1">
                <p className={`truncate text-sm font-medium ${isSelected ? 'text-primary' : 'text-text'}`}>
                  {store.name}
                </p>
                {(store.street || store.address) && (
                  <p className="mt-0.5 truncate text-xs text-text-subtle">
                    {store.street
                      ? `${store.street}, ${store.wardName ?? ''}, ${store.provinceName ?? ''}`
                      : store.address}
                  </p>
                )}
              </div>
              {isSelected && <FiCheck size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />}
            </button>
          );
        })
      )}
      <Link
        to="/stores"
        onClick={closeStoreDropdown}
        className="mt-1 flex items-center justify-center gap-1.5 border-t border-border px-3 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-surface-muted"
      >
        {t('viewAllBranches', { ns: 'common', count: activeStores.length, defaultValue: `Xem tất cả ${activeStores.length} chi nhánh` })} →
      </Link>
    </div>
  );

  const isHome = location.pathname === '/';
  const scrolled = typeof window !== 'undefined' && window.scrollY > 4;
  const effectiveHeaderHidden = headerHidden && !searchOpen && !storeDropdownOpen;

  return (
    <>
      <header
        ref={headerRef}
        className={`sticky top-0 z-30 w-full max-w-full overflow-x-clip border-b border-border/80 bg-surface/90 backdrop-blur-xl transition-transform duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] will-change-transform motion-reduce:transition-none ${
          scrolled ? 'shadow-[0_1px_10px_rgba(28,25,23,0.06)]' : 'shadow-[0_1px_0_rgba(28,25,23,0.04)]'
        } ${effectiveHeaderHidden ? '-translate-y-full' : 'translate-y-0'}`}
      >
        <div className="h-1 w-full bg-gradient-to-r from-rose-600 via-rose-500 to-amber-400" aria-hidden="true" />
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-2 px-3 sm:h-auto sm:min-h-[64px] sm:gap-4 sm:px-4 sm:py-3">
          {/* Logo */}
          <Link
            to="/"
            className="group flex min-w-0 shrink-0 items-center gap-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-2.5"
            aria-label="SmartShop"
          >
            <span className="relative shrink-0">
              <img
                src="/logo-fastfood.png"
                alt=""
                className="h-9 w-9 rounded-xl object-contain transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-3 sm:h-10 sm:w-10"
                width="40"
                height="40"
                decoding="async"
              />
              <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-surface" aria-hidden="true" />
            </span>
            <span className="truncate text-base font-extrabold leading-tight tracking-tight text-primary sm:text-lg">SmartShop</span>
          </Link>

          {/* Flash Sales link (desktop) */}
          {hasActiveFlashSales && (
            <Link
              to="/flash-sales"
              className="hidden shrink-0 items-center gap-1.5 rounded-full border border-amber-200 bg-gradient-to-r from-amber-50 to-rose-50 px-3 py-1.5 text-sm font-semibold text-amber-700 transition-all hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:inline-flex"
            >
              <FiZap size={13} aria-hidden="true" className="text-accent-strong" />
              {t('flashSales', { ns: 'common' })}
            </Link>
          )}

          {/* Home search (desktop) */}
          {isHome && (
            <form
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                const q = navSearch.trim();
                navigate(q ? `/products?q=${encodeURIComponent(q)}` : '/products');
              }}
              className="hidden w-full min-w-0 items-center md:flex md:max-w-[220px] lg:max-w-xs"
            >
              <label className="relative block w-full">
                <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-subtle" size={15} aria-hidden="true" />
                <input
                  value={navSearch}
                  onChange={(e) => setNavSearch(e.target.value)}
                  placeholder={t('searchPlaceholder', { ns: 'product', defaultValue: 'Tìm sản phẩm...' })}
                  className="h-10 w-full rounded-full border border-border bg-surface-muted/70 pl-9 pr-3 text-sm text-text placeholder:text-text-subtle focus:border-primary/40 focus:outline-none focus:ring-2 focus:ring-ring"
                  aria-label={t('searchPlaceholder', { ns: 'product', defaultValue: 'Tìm sản phẩm...' })}
                />
              </label>
            </form>
          )}

          {/* Store picker (desktop) */}
          <div className="relative hidden shrink-0 md:block">
            <button
              ref={desktopStoreBtnRef}
              type="button"
              onClick={() => openStoreDropdown('desktop')}
              aria-haspopup="true"
              aria-expanded={storeDropdownOpen && storeAnchorRef === desktopStoreBtnRef}
              aria-label={selectedStore ? selectedStore.name : t('selectBranch', { ns: 'common' })}
              className={`flex h-10 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                selectedStore
                  ? 'border-rose-200 bg-primary-soft text-primary hover:bg-primary-soft-hover'
                  : 'border-border bg-surface-muted text-text-muted hover:bg-surface-sunken'
              }`}
            >
              <FiMapPin size={13} aria-hidden="true" className={selectedStore ? 'text-primary' : 'text-text-subtle'} />
              <span className="max-w-[120px] truncate font-medium">
                {selectedStore ? selectedStore.name : t('selectBranch', { ns: 'common' })}
              </span>
              <FiChevronDown
                size={13}
                aria-hidden="true"
                className={`transition-transform ${storeDropdownOpen && storeAnchorRef === desktopStoreBtnRef ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          {/* Store picker (mobile - middle pill) */}
          <div className="relative mx-1 min-w-[95px] max-w-[145px] flex-1 md:hidden">
            <button
              ref={mobileStoreBtnRef}
              type="button"
              onClick={() => openStoreDropdown('mobile')}
              aria-haspopup="true"
              aria-expanded={storeDropdownOpen && storeAnchorRef === mobileStoreBtnRef}
              aria-label={selectedStore ? selectedStore.name : t('selectBranch', { ns: 'common' })}
              className="flex w-full min-w-[95px] max-w-[145px] items-center gap-1 rounded-full border border-rose-100 bg-rose-50/80 px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <FiMapPin size={12} aria-hidden="true" className="shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate text-left">
                {selectedStore ? selectedStore.name : t('selectBranch', { ns: 'common' })}
              </span>
              <FiChevronDown
                size={12}
                aria-hidden="true"
                className={`shrink-0 transition-transform ${storeDropdownOpen && storeAnchorRef === mobileStoreBtnRef ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          {/* Right actions */}
          <div className="ml-auto flex min-w-0 shrink-0 items-center gap-3 md:order-3">
            {/* Mobile search icon */}
            <button
              type="button"
              onClick={() => {
                setMobileSearchQuery('');
                setMobileAiMode(false);
                openSearch();
              }}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
              aria-label={t('searchLabel', { ns: 'common', defaultValue: 'Tìm kiếm' })}
              aria-expanded={searchOpen}
              aria-controls="mobile-search-overlay"
            >
              <FiSearch size={20} aria-hidden="true" />
            </button>

            {/* Desktop quick search icon on pages without a center search bar */}
            {!isHome && !children && (
              <button
                type="button"
                onClick={() => navigate('/products')}
                aria-label={t('searchLabel', { ns: 'common', defaultValue: 'Tìm kiếm' })}
                title={t('searchLabel', { ns: 'common', defaultValue: 'Tìm kiếm' })}
                className="hidden h-10 w-10 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:inline-flex"
              >
                <FiSearch size={18} aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? t('switchToLight', { ns: 'common', defaultValue: 'Switch to light mode' }) : t('switchToDark', { ns: 'common', defaultValue: 'Switch to dark mode' })}
              title={isDark ? t('switchToLight', { ns: 'common', defaultValue: 'Switch to light mode' }) : t('switchToDark', { ns: 'common', defaultValue: 'Switch to dark mode' })}
              className="hidden h-10 w-10 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:inline-flex"
            >
              {isDark ? <FiSun size={18} aria-hidden="true" /> : <FiMoon size={18} aria-hidden="true" />}
            </button>
            <div className="hidden md:block">
              <LanguageSwitcher />
            </div>

            {isAuthenticated ? (
              <>
                <Link
                  to="/profile"
                  title={t('profile', { ns: 'auth' })}
                  className="mr-1 hidden items-center gap-1.5 rounded-full border border-rose-100 bg-primary-soft px-2.5 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary-soft-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:flex"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-on-primary">
                    {user?.firstName?.charAt(0)?.toUpperCase() ?? <FiUser size={10} aria-hidden="true" />}
                  </span>
                  {user?.firstName}
                </Link>

                <Link
                  to="/wishlist"
                  title={t('wishlist', { ns: 'product' })}
                  className={iconLinkClass}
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
                  className={iconLinkClass}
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
                  className={iconLinkClass}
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
                    className={iconLinkClass}
                  >
                    <FiGrid size={18} aria-hidden="true" />
                  </Link>
                )}

                <button
                  type="button"
                  onClick={handleLogout}
                  title={t('logoutTitle', { ns: 'auth' })}
                  aria-label={t('logoutTitle', { ns: 'auth' })}
                  className="hidden h-10 w-10 items-center justify-center rounded-full text-text-subtle transition-colors hover:bg-danger-soft hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:inline-flex"
                >
                  <FiLogOut size={19} aria-hidden="true" />
                </button>
              </>
            ) : (
              <>
                {/* Mobile compact login (replaces bell when guest) */}
                <Link
                  to="/login"
                  aria-label={t('login', { ns: 'auth' })}
                  title={t('login', { ns: 'auth' })}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-600 text-white transition-colors hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
                >
                  <FiUser size={16} aria-hidden="true" />
                </Link>

                <div className="hidden items-center gap-1 md:flex">
                  <Link to="/login" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
                    {t('login', { ns: 'auth' })}
                  </Link>
                  <Link to="/register" className={buttonClasses({ variant: 'primary', size: 'sm' })}>
                    {t('register', { ns: 'auth' })}
                  </Link>
                </div>
              </>
            )}
          </div>

          {/* Center slot (search bar, etc.) - desktop only to keep mobile header one row */}
          {children && (
            <div className="order-2 hidden w-full min-w-0 md:block md:max-w-xl md:flex-1">
              {children}
            </div>
          )}
        </div>
      </header>

      {/* Mobile full-screen search overlay */}
      {searchOpen && (
        <div
          id="mobile-search-overlay"
          className="fixed inset-0 z-[80] bg-black/45 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t('searchLabel', { ns: 'common', defaultValue: 'Tìm kiếm' })}
        >
          <div className="flex h-full flex-col bg-surface px-4 pb-6 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)]">
            <div className="mb-4 flex items-center justify-between gap-3">
              <p className="text-base font-semibold text-text">{t('searchLabel', { ns: 'common', defaultValue: 'Tìm kiếm' })}</p>
              <button
                type="button"
                onClick={() => { closeSearch(); setMobileAiMode(false); }}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-text-muted hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={t('close', { ns: 'common', defaultValue: 'Đóng' })}
              >
                <FiX size={20} aria-hidden="true" />
              </button>
            </div>

            {mobileAiMode ? (
              <div className="min-h-0 flex-1 overflow-y-auto">
                <AISearchBar onClose={() => { setMobileAiMode(false); closeSearch(); }} />
                <button
                  type="button"
                  onClick={() => setMobileAiMode(false)}
                  className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-medium text-text-muted hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <FiSearch size={16} aria-hidden="true" />
                  {t('switchToNormalSearchMode', { ns: 'common', defaultValue: 'Tìm thường' })}
                </button>
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto">
                <form onSubmit={submitMobileSearch} className="space-y-3">
                  <label className="relative block">
                    <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-subtle" size={18} aria-hidden="true" />
                    <input
                      ref={mobileSearchInputRef}
                      value={mobileSearchQuery}
                      onChange={(e) => setMobileSearchQuery(e.target.value)}
                      placeholder={t('searchPlaceholder', { ns: 'product', defaultValue: 'Tìm sản phẩm...' })}
                      className="h-12 w-full rounded-2xl border border-border bg-surface-muted/60 pl-10 pr-3 text-sm text-text placeholder:text-text-subtle focus:border-primary/40 focus:outline-none focus:ring-2 focus:ring-ring"
                      aria-label={t('searchPlaceholder', { ns: 'product', defaultValue: 'Tìm sản phẩm...' })}
                    />
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <FiSearch size={16} aria-hidden="true" />
                      {t('searchLabel', { ns: 'common', defaultValue: 'Tìm kiếm' })}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileAiMode(true)}
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-primary-soft px-4 text-sm font-semibold text-primary hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <FiCpu size={16} aria-hidden="true" />
                      AI
                    </button>
                  </div>
                </form>
                <p className="mt-4 text-xs text-text-subtle">
                  {t('searchHintMobile', { ns: 'common', defaultValue: 'Nhập tên món hoặc chuyển sang AI để tìm theo mô tả.' })}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      <PortalDropdown
        open={storeDropdownOpen}
        anchorRef={storeAnchorRef}
        onClose={closeStoreDropdown}
        align={storeAlign}
        aria-label={t('selectBranch', { ns: 'common' })}
        className={storeAlign === 'full-mobile' ? '' : 'w-[min(18rem,calc(100vw-1.5rem))]'}
      >
        {storeDropdownContent}
      </PortalDropdown>

      <MobileTabBar />
      <AccountSheet />
    </>
  );
}




