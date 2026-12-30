import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { categoryService, productService } from '../services/productService';
import { catalogService } from '../services/catalogService';
import { cartService } from '../services/cartService';
import { storeService } from '../services/storeService';
import { useFlashSaleStore } from '../store/useFlashSaleStore';
import { useMobileUiStore } from '../store/useMobileUiStore';
import { useAuthStore } from '../store/authStore';
import { useStoreSelectionStore } from '../store/useStoreSelectionStore';
import type { CategoryDto, PagedResult, ProductDto, SizeWithPrice } from '../types/product';
import type { CatalogItemDto } from '../types/catalog';
import { FiSearch, FiCpu, FiShoppingCart, FiX, FiArrowRight, FiMapPin } from 'react-icons/fi';
import AISearchBar from '../components/AISearchBar';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { Button, PageLoading } from '../components/ui';
import ProductCard from '../components/ProductCard';
import ComboCard from '../components/ComboCard';
import { usePageMeta } from '../hooks/usePageMeta';
import { useAuthGate } from '../hooks/useAuthGate';
import { useScrollHideLock, useStickyStuck } from '../hooks/useScrollHide';
import { formatPrice } from '../utils/formatters';
import { getProductPricing } from '../utils/productPricing';
import { getImageUrl } from '../utils/imageUrl';

const PRICE_RANGES = [
  { key: 'under50', min: undefined, max: 50000 },
  { key: '50to100', min: 50000, max: 100000 },
  { key: '100to200', min: 100000, max: 200000 },
  { key: 'over200', min: 200000, max: undefined },
] as const;

export default function ProductListPage() {
  const { t } = useTranslation('product');
  const { t: tCommon } = useTranslation('common');
  const { t: tToast } = useTranslation('toast');
  const navigate = useNavigate();
  const { refreshCartCount } = useAuthStore();
  const { selectedStore } = useStoreSelectionStore();
  const selectedStoreId = selectedStore?.id;

  const [searchParams, setSearchParams] = useSearchParams();
  usePageMeta({ title: t('bannerTitle'), description: t('bannerSub') });

  // Toàn bộ filter nằm trên URL: F5, back/forward và link chia sẻ giữ nguyên.
  const categoryId = searchParams.get('categoryId') ?? undefined;
  const sortParam = Number(searchParams.get('sort'));
  const sortBy =
    Number.isInteger(sortParam) && sortParam >= 0 && sortParam <= 5 ? sortParam : 0;
  const search = searchParams.get('q') ?? '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const minPriceParam = Number(searchParams.get('minPrice'));
  const priceMin = minPriceParam > 0 ? minPriceParam : undefined;
  const maxPriceParam = Number(searchParams.get('maxPrice'));
  const priceMax = maxPriceParam > 0 ? maxPriceParam : undefined;
  const inStockOnly = searchParams.get('inStock') === '1';

  const [products, setProducts] = useState<PagedResult<ProductDto> | null>(null);
  const [combos, setCombos] = useState<CatalogItemDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [searchInput, setSearchInput] = useState(search);
  const [aiMode, setAiMode] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  useEffect(() => {
    if (!mobileSearchOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileSearchOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSearchOpen]);
  const [loading, setLoading] = useState(false);
  const [combosLoading, setCombosLoading] = useState(false);
  const [stockLoading, setStockLoading] = useState(false);
  const [stockByProductId, setStockByProductId] = useState<Record<string, number>>({});
  const [addingId, setAddingId] = useState<string | null>(null);
  const [showComboView, setShowComboView] = useState(false);
  const [comboSearch, setComboSearch] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [sizePickerProduct, setSizePickerProduct] = useState<ProductDto | null>(null);
  const [selectedSize, setSelectedSize] = useState<SizeWithPrice | null>(null);
  const [searchFocused, setSearchFocused] = useState(false);

  // Header và thanh tìm kiếm/lọc dùng chung state ẩn/hiện theo hướng cuộn (Navbar điều khiển).
  const filterToolbarHidden = useMobileUiStore((s) => s.scrollHidden);
  const headerHeight = useMobileUiStore((s) => s.headerHeight);

  // Đang mở bộ lọc / modal / focus ô tìm kiếm thì giữ thanh không tự ẩn.
  useScrollHideLock(
    mobileFiltersOpen || mobileSearchOpen || aiMode || !!sizePickerProduct || searchFocused
  );

  const { flashSaleMap, fetchIfStale, expireItem } = useFlashSaleStore();

  useEffect(() => {
    fetchIfStale();
  }, [fetchIfStale]);

  useEffect(() => {
    categoryService.getCategories().then((items) => setCategories(items ?? [])).catch(console.error);
    setCombosLoading(true);
    catalogService
      .getCatalog(1, 50)
      .then((result) => setCombos(result.combos))
      .catch((error) => {
        console.warn('Failed to fetch combos:', error);
        setCombos([]);
      })
      .finally(() => setCombosLoading(false));
  }, []);

  useEffect(() => {
    setLoading(true);
    productService
      .getProducts({
        page,
        pageSize: 12,
        categoryId,
        search: search || undefined,
        sortBy,
        storeId: selectedStoreId,
        priceMin,
        priceMax,
      })
      .then(setProducts)
      .catch(() => setProducts(null))
      .finally(() => setLoading(false));
  }, [page, categoryId, search, sortBy, selectedStoreId, priceMin, priceMax]);

  useEffect(() => {
    const visibleProducts = products?.items ?? [];
    if (!selectedStoreId || visibleProducts.length === 0) {
      setStockByProductId({});
      return;
    }

    let cancelled = false;
    setStockLoading(true);
    storeService
      .getBulkStock(selectedStoreId, visibleProducts.map((p) => p.id))
      .then((stock) => {
        if (!cancelled) setStockByProductId(stock);
      })
      .catch(() => {
        if (!cancelled) setStockByProductId({});
      })
      .finally(() => {
        if (!cancelled) setStockLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [products, selectedStoreId]);

  /** Ghi 1 filter lên URL và luôn quay về trang 1 khi filter đổi. */
  const updateParams = (patch: Record<string, string | undefined>) => {
    const params = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined || value === '') params.delete(key);
      else params.set(key, value);
    }
    params.delete('page');
    setSearchParams(params, { replace: true });
  };

  const applySearch = (value: string) => {
    updateParams({ q: value.trim() || undefined });
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    applySearch(searchInput);
  };

  // Gõ tới đâu lọc tới đó sau 350ms; Enter vẫn áp dụng ngay.
  useEffect(() => {
    if (searchInput.trim() === search) return;
    const timer = setTimeout(() => applySearch(searchInput), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput, search]);

  // Back/forward đổi URL → đồng bộ lại ô nhập.
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  /** Ghi bộ lọc hiện tại lên URL (replace để không làm rối lịch sử back). */
  const syncFilters = (nextCategoryId: string | undefined, nextSort: number) => {
    const params = new URLSearchParams(searchParams);
    if (nextCategoryId) params.set('categoryId', nextCategoryId);
    else params.delete('categoryId');
    if (nextSort) params.set('sort', String(nextSort));
    else params.delete('sort');
    params.delete('page');
    setSearchParams(params, { replace: true });
  };

  const handlePriceRange = (min?: number, max?: number) => {
    const isSame = priceMin === min && priceMax === max;
    updateParams({
      minPrice: isSame || min === undefined ? undefined : String(min),
      maxPrice: isSame || max === undefined ? undefined : String(max),
    });
  };

  const handleToggleInStock = () => {
    updateParams({ inStock: inStockOnly ? undefined : '1' });
  };

  const clearFilters = () => {
    setSearchParams(new URLSearchParams(), { replace: true });
    setSearchInput('');
  };

  const goToPage = (next: number) => {
    const params = new URLSearchParams(searchParams);
    if (next <= 1) params.delete('page');
    else params.set('page', String(next));
    setSearchParams(params, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Lọc "còn hàng" dựa trên tồn kho chi nhánh đang chọn, chỉ trong trang hiện tại
  // (backend chưa lọc tồn kho ở tầng phân trang).
  const displayedProducts = (products?.items ?? []).filter(
    // Khi tồn kho còn đang tải thì chưa lọc, tránh ẩn oan cả danh sách.
    (product) =>
      !inStockOnly || !selectedStore || stockLoading || (stockByProductId[product.id] ?? 0) > 0
  );

  const bannerSpotlight = useMemo(() => {
    const items = displayedProducts;
    if (items.length === 0) return null;
    const scored = items.map((product) => {
      const fs = flashSaleMap[product.id];
      const pricing = getProductPricing(product);
      return {
        product,
        pricing,
        displayPrice: fs ? fs.salePrice : pricing.displayPrice,
        discountPercent: fs?.percentDiscount ?? pricing.discountPercent,
      };
    });
    return scored.reduce((best, current) =>
      current.discountPercent > best.discountPercent ? current : best
    , scored[0]);
  }, [displayedProducts, flashSaleMap]);

  const totalProducts = products?.totalCount ?? displayedProducts.length;

  const handleCategoryChange = (id: string | undefined) => {
    syncFilters(id, sortBy); // syncFilters tự reset page
    setShowComboView(false);
  };

  const handleToggleComboView = () => {
    setShowComboView((v) => !v);
    if (!showComboView) {
      syncFilters(undefined, sortBy);
      setComboSearch('');
    }
  };

  const handleSortChange = (value: number) => {
    syncFilters(categoryId, value);
  };

  const requireAuth = useAuthGate();

  // Vị trí sticky của thanh lọc = chiều cao Header thật (fallback 60px khi chưa đo xong).
  const toolbarTop = headerHeight || 60;
  const toolbarRef = useRef<HTMLDivElement>(null);
  const toolbarStuck = useStickyStuck(toolbarRef, toolbarTop);
  // Chỉ ẩn khi thanh đã ghim dưới Header; còn trong luồng tài liệu thì cuộn đi tự nhiên.
  const hideToolbar = filterToolbarHidden && toolbarStuck;

  const handleQuickAdd = async (e: React.MouseEvent, product: ProductDto) => {
    e.preventDefault();
    e.stopPropagation();
    if (!requireAuth({ type: 'product', productId: product.id, quantity: 1, redirectTo: '/cart' }))
      return;
    const pricing = getProductPricing(product);
    if (pricing.isMisconfiguredSizes) {
      toast.error(t('sizeUnavailable', { defaultValue: 'Tạm chưa bán' }));
      return;
    }
    if (pricing.hasRealSizes) {
      setSelectedSize(null);
      setSizePickerProduct(product);
      return;
    }
    if (selectedStore && stockByProductId[product.id] === 0) {
      toast.error(tToast('outOfStockAtSelectedBranch'));
      return;
    }
    setAddingId(product.id);
    try {
      await cartService.addToCart(product.id, 1);
      refreshCartCount();
      toast.success(tToast('addedToCart', { name: product.name }));
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { errors?: string[] } } })?.response?.data?.errors?.[0];
      toast.error(msg ?? tToast('addToCartFailed'));
    } finally {
      setAddingId(null);
    }
  };

  const handleAddSelectedSize = async () => {
    if (!sizePickerProduct || !selectedSize) return;
    if (!requireAuth({ type: 'product', productId: sizePickerProduct.id, quantity: 1, redirectTo: '/cart' }))
      return;
    setAddingId(sizePickerProduct.id);
    try {
      await cartService.addToCart(sizePickerProduct.id, 1, selectedSize.id);
      refreshCartCount();
      toast.success(tToast('addedToCart', { name: `${sizePickerProduct.name} (${selectedSize.label})` }));
      setSizePickerProduct(null);
      setSelectedSize(null);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { errors?: string[] } } })?.response?.data?.errors?.[0];
      toast.error(msg ?? tToast('addToCartFailed'));
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-surface-muted">
      <Navbar>
        <div className="w-full min-w-0">
          {/* Mobile: trigger mở overlay toàn màn hình */}
          <button
            type="button"
            onClick={() => setMobileSearchOpen(true)}
            className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm text-text-subtle shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:hidden"
            aria-label={t('searchPlaceholder')}
          >
            <FiSearch size={16} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-left">{search || t('searchPlaceholder')}</span>
            <span className="inline-flex h-8 items-center rounded-lg border border-rose-200 bg-primary-soft px-2 text-[11px] font-semibold text-primary">AI</span>
          </button>

          {/* Desktop: search shell gộp 1 hàng */}
          <div className="hidden sm:block">
            {aiMode ? (
              <AISearchBar onClose={() => setAiMode(false)} />
            ) : (
              <form onSubmit={handleSearch} className="relative w-full min-w-0">
                <input
                  className="min-h-11 w-full min-w-0 rounded-xl border border-border bg-surface py-2.5 pl-4 pr-24 text-sm text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-ring"
                  placeholder={t('searchPlaceholder')}
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  aria-label={t('searchPlaceholder')}
                />
                <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setAiMode(true)}
                    title={t('product:aiSearchPlaceholder', { defaultValue: 'Tìm bằng AI' })}
                    aria-label={t('product:aiSearchPlaceholder', { defaultValue: 'Tìm bằng AI' })}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-rose-200 bg-primary-soft px-2.5 text-xs font-semibold text-primary transition-colors hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <FiCpu size={14} aria-hidden="true" />
                    AI
                  </button>
                  <button
                    type="submit"
                    aria-label={t('searchLabel', { ns: 'common', defaultValue: 'Tìm kiếm' })}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-text-subtle transition-colors hover:bg-surface-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <FiSearch size={18} aria-hidden="true" />
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </Navbar>

      {mobileSearchOpen && (
        <div className="fixed inset-0 z-[70] bg-black/45 sm:hidden" role="dialog" aria-modal="true" aria-label={t('searchPlaceholder')}>
          <div className="h-full bg-surface px-4 pb-6 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)]">
            <div className="mb-4 flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-text">{t('searchLabel', { ns: 'common', defaultValue: 'Tìm kiếm' })}</p>
              <button
                type="button"
                onClick={() => setMobileSearchOpen(false)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-text-muted hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={t('close', { ns: 'common', defaultValue: 'Đóng' })}
              >
                <FiX size={20} aria-hidden="true" />
              </button>
            </div>

            {aiMode ? (
              <AISearchBar onClose={() => { setAiMode(false); setMobileSearchOpen(false); }} />
            ) : (
              <form
                onSubmit={(e) => {
                  handleSearch(e);
                  setMobileSearchOpen(false);
                }}
                className="relative w-full min-w-0"
              >
                <input
                  autoFocus
                  className="min-h-12 w-full min-w-0 rounded-xl border border-border bg-surface py-3 pl-4 pr-24 text-base text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-ring"
                  placeholder={t('searchPlaceholder')}
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  aria-label={t('searchPlaceholder')}
                />
                <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setAiMode(true)}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-rose-200 bg-primary-soft px-2.5 text-xs font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={t('product:aiSearchPlaceholder', { defaultValue: 'Tìm bằng AI' })}
                  >
                    <FiCpu size={14} aria-hidden="true" />
                    AI
                  </button>
                  <button
                    type="submit"
                    aria-label={t('searchLabel', { ns: 'common', defaultValue: 'Tìm kiếm' })}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-text-subtle hover:bg-surface-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <FiSearch size={18} aria-hidden="true" />
                  </button>
                </div>
              </form>
            )}

            <p className="mt-4 text-xs text-text-subtle">
              {aiMode
                ? t('aiSearchHint', { ns: 'common', defaultValue: 'Nhập mô tả món bạn muốn, AI sẽ gợi ý sản phẩm phù hợp.' })
                : t('searchHint', { ns: 'common', defaultValue: 'Nhập tên sản phẩm để tìm nhanh.' })}
            </p>
          </div>
        </div>
      )}

      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 md:flex-row md:gap-6">
        {/* Sidebar Categories — mobile: dải chip cuộn ngang, desktop: cột dọc */}
        <aside className="md:w-52 md:shrink-0 md:self-start md:sticky md:top-24">
          <h3 className="mb-2 font-semibold text-text md:mb-3">{t('categoryHeader')}</h3>
          <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:block md:space-y-1 md:overflow-visible md:px-0 md:pb-0">
            <li className="shrink-0 md:shrink">
              <button
                onClick={() => handleCategoryChange(undefined)}
                aria-pressed={!categoryId && !showComboView}
                className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-sm transition-colors md:w-full md:rounded md:border-0 md:text-left ${
                  !categoryId && !showComboView
                    ? 'border-rose-200 bg-rose-100 font-medium text-rose-700'
                    : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-100 md:border-0'
                }`}
              >
                {tCommon('all')}
              </button>
            </li>
            {categories.map((cat) => (
              <li key={cat.id} className="shrink-0 md:shrink">
                <button
                  onClick={() => handleCategoryChange(cat.id)}
                  aria-pressed={categoryId === cat.id && !showComboView}
                  className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-sm transition-colors md:w-full md:rounded md:border-0 md:text-left ${
                    categoryId === cat.id && !showComboView
                      ? 'border-rose-200 bg-rose-100 font-medium text-rose-700'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-100 md:border-0'
                  }`}
                >
                  {cat.name}
                </button>
              </li>
            ))}
          </ul>

          {combos.length > 0 && (
            <div className="mt-5">
              <div className="border-t border-border pt-4">
                <h3 className="mb-2 font-semibold text-text">{t('specialCombos')}</h3>
                <button
                  onClick={handleToggleComboView}
                  aria-pressed={showComboView}
                  className={`flex w-full items-center gap-2 rounded px-3 py-1.5 text-left text-sm transition-colors ${
                    showComboView
                      ? 'bg-amber-100 font-medium text-amber-700'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  <span aria-hidden="true">🎁</span>
                  <span>{t('viewAllCombos', { count: combos.length })}</span>
                </button>
              </div>
            </div>
          )}
        </aside>

        {/* Main */}
        <main className="flex-1">
          <div className="relative mb-4 overflow-hidden rounded-2xl border border-rose-100 bg-gradient-to-r from-[#FFF1F2] via-[#FFF8F8] to-[#FFF5F5] shadow-sm">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(225,29,72,0.08)_1px,transparent_1px)] bg-[length:20px_20px]" aria-hidden="true" />
            <div className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-rose-200/50 blur-3xl" aria-hidden="true" />
            <div className="pointer-events-none absolute -bottom-16 right-1/3 h-40 w-40 rounded-full bg-amber-100/60 blur-3xl" aria-hidden="true" />

            <div className="relative grid gap-5 px-4 py-6 sm:px-6 sm:py-7 lg:grid-cols-[3fr_2fr] lg:items-center lg:gap-8">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-white/85 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-rose-600 shadow-sm">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  {t('bannerLiveBadge', { defaultValue: 'Bếp đang hoạt động • Giao nóng tận nơi' })}
                </span>
                <h1 className="mt-3 max-w-2xl text-2xl font-bold leading-tight tracking-tight text-gray-900 md:text-3xl">
                  {t('bannerSplitTitle', { defaultValue: 'Đặt đồ ăn nhanh, giao nóng hổi trong vài chạm' })}
                </h1>
                <p className="mt-2 max-w-xl text-sm text-gray-600">
                  {t('bannerSplitSub', { defaultValue: 'Burger, gà rán, pizza chuẩn vị — chế biến tươi mới ngay khi bạn đặt đơn.' })}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-100 bg-white/85 px-3 py-1.5 text-xs font-medium text-gray-700 shadow-sm">
                    🍽️ {t('bannerStatsProducts', { count: totalProducts, defaultValue: `${totalProducts} món đang mở bán` })}
                  </span>
                  <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-rose-100 bg-white/85 px-3 py-1.5 text-xs font-medium text-gray-700 shadow-sm">
                    <FiMapPin size={13} aria-hidden="true" className="shrink-0 text-primary" />
                    <span className="truncate">
                      {selectedStore ? selectedStore.name : tCommon('selectBranchPrompt', { defaultValue: 'Chọn chi nhánh' })}
                    </span>
                  </span>
                </div>
              </div>

              {bannerSpotlight ? (
                <button
                  type="button"
                  onClick={() => navigate(`/products/${bannerSpotlight.product.slug}`)}
                  className="group flex w-full items-center gap-3 rounded-xl border border-white bg-white/85 p-3 text-left shadow-sm backdrop-blur-md transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-stone-100 sm:h-24 sm:w-24">
                    {bannerSpotlight.product.imageUrl ? (
                      <img
                        src={getImageUrl(bannerSpotlight.product.imageUrl)}
                        alt={bannerSpotlight.product.name}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-rose-50 to-amber-50 text-primary/50">
                        <FiShoppingCart size={24} aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="inline-flex items-center rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">
                      {bannerSpotlight.discountPercent > 0
                        ? t('bannerSpotlightDiscount', {
                            percent: bannerSpotlight.discountPercent,
                            defaultValue: `Giảm ${bannerSpotlight.discountPercent}%`,
                          })
                        : t('bannerSpotlightLabel', { defaultValue: 'Gợi ý hôm nay' })}
                    </span>
                    <p className="mt-1 line-clamp-1 text-sm font-bold text-gray-900">{bannerSpotlight.product.name}</p>
                    <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
                      <span className="text-base font-extrabold text-primary">{formatPrice(bannerSpotlight.displayPrice)}</span>
                      {bannerSpotlight.pricing.strikePrice != null && bannerSpotlight.pricing.strikePrice > bannerSpotlight.displayPrice && (
                        <span className="text-xs text-gray-400 line-through">{formatPrice(bannerSpotlight.pricing.strikePrice)}</span>
                      )}
                    </div>
                    <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
                      {t('bannerSpotlightCta', { defaultValue: 'Xem chi tiết' })}
                      <FiArrowRight size={12} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </button>
              ) : (
                <div className="hidden lg:block" />
              )}
            </div>
          </div>

          {/* Toolbar: result count + sort — sticky ngay dưới Header, ẩn/hiện cùng nhịp khi cuộn.
              `top` = chiều cao Header thật (đo trong Navbar). Khi ẩn, translateY trừ thêm
              đúng phần chiều cao đó để thanh trượt hẳn ra khỏi mép trên (tương đương
              top: 0 + translateY(-100%)) mà không phải animate `top` gây reflow. */}
          <div
            ref={toolbarRef}
            className="mb-4 sticky z-20 rounded-2xl border border-border bg-surface/95 p-3 shadow-sm backdrop-blur transition-transform duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] will-change-transform motion-reduce:transition-none"
            style={{
              top: toolbarTop,
              transform: hideToolbar
                ? `translateY(calc(-100% - ${toolbarTop}px))`
                : 'translateY(0px)',
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 text-sm text-text-muted">
                {products && t('showingItems', { current: displayedProducts.length, total: products.totalCount })}
              </span>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm font-medium text-text hover:border-primary/30 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:hidden"
                aria-expanded={mobileFiltersOpen}
                aria-controls="product-filters"
              >
                <span>{tCommon('filter', { defaultValue: 'Bộ lọc' })}</span>
                <svg className={`h-4 w-4 transition-transform ${mobileFiltersOpen ? 'rotate-180' : ''}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                  <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.51a.75.75 0 01-1.08 0l-4.25-4.51a.75.75 0 01.02-1.06z" clipRule="evenodd" />
                </svg>
              </button>
            </div>

            <div id="product-filters" className={`${mobileFiltersOpen ? 'mt-3 flex' : 'hidden'} flex-wrap items-center gap-2 sm:mt-3 sm:flex`}>
                <label className="flex items-center gap-2 text-sm text-text-muted">
                  <span className="hidden sm:inline">{t('priceFilter')}</span>
                  <select
                    value={
                      priceMin === undefined && priceMax === 50000 ? 'under50'
                      : priceMin === 50000 && priceMax === 100000 ? '50to100'
                      : priceMin === 100000 && priceMax === 200000 ? '100to200'
                      : priceMin === 200000 && priceMax === undefined ? 'over200'
                      : ''
                    }
                    onChange={(e) => {
                      const v = e.target.value;
                      const found = PRICE_RANGES.find((r) => r.key === v);
                      if (!found) handlePriceRange(undefined, undefined);
                      else handlePriceRange(found.min, found.max);
                    }}
                    className="min-h-11 rounded-xl border border-border bg-surface px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-ring"
                    aria-label={t('priceFilter')}
                  >
                    <option value="">{t('allPrices', { defaultValue: 'Tất cả mức giá' })}</option>
                    {PRICE_RANGES.map((range) => (
                      <option key={range.key} value={range.key}>{t(`price_${range.key}`)}</option>
                    ))}
                  </select>
                </label>

                <label className="flex items-center gap-2 text-sm text-text-muted">
                  <span className="hidden sm:inline">{tCommon('sortBy')}</span>
                  <select
                    value={sortBy}
                    onChange={(e) => handleSortChange(Number(e.target.value))}
                    className="min-h-11 rounded-xl border border-border bg-surface px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-ring"
                    aria-label={tCommon('sortBy')}
                  >
                    <option value={0}>{t('sortNewest')}</option>
                    <option value={5}>{t('sortBestSeller')}</option>
                    <option value={1}>{t('sortPriceAsc')}</option>
                    <option value={2}>{t('sortPriceDesc')}</option>
                    <option value={3}>{t('sortNameAZ')}</option>
                    <option value={4}>{t('sortNameZA')}</option>
                  </select>
                </label>

                {selectedStore && (
                  <button
                    onClick={handleToggleInStock}
                    aria-pressed={inStockOnly}
                    className={`inline-flex min-h-11 items-center rounded-xl border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      inStockOnly
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-border bg-surface text-text-muted hover:border-primary/30 hover:text-primary'
                    }`}
                  >
                    {t('inStockOnly')}
                  </button>
                )}

                {(categoryId || search || sortBy !== 0 || priceMin !== undefined || priceMax !== undefined || inStockOnly || showComboView) && (
                  <button
                    onClick={() => { clearFilters(); setShowComboView(false); }}
                    className="inline-flex min-h-11 items-center rounded-xl border border-rose-200 bg-primary-soft px-3 py-2 text-sm font-medium text-primary hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {t('clearFilters')}
                  </button>
                )}
            </div>
            {inStockOnly && selectedStore && (
              <p className="mt-2 text-xs text-text-subtle">{t('inStockThisPage')}</p>
            )}
          </div>

          {/* Combo View Mode */}
          {showComboView ? (
            <div>
              <div className="mb-5 flex flex-wrap items-center gap-3">
                <h2 className="text-xl font-bold text-gray-900">{t('specialCombos')}</h2>
                <span className="text-sm text-gray-400">({combos.length} combo)</span>
                <div className="relative w-full sm:ml-auto sm:w-auto">
                  <input
                    type="text"
                    value={comboSearch}
                    onChange={(e) => setComboSearch(e.target.value)}
                    placeholder={t('searchCombo')}
                    className="border border-gray-300 rounded-lg pl-3 pr-8 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 w-full sm:w-52"
                  />
                  {comboSearch && (
                    <button
                      onClick={() => setComboSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs"
                    >✕</button>
                  )}
                </div>
              </div>
              {combosLoading ? (
                <div className="flex items-center justify-center h-40 text-gray-400">{tCommon('loading')}</div>
              ) : (
                <>
                  {(() => {
                    const filtered = combos.filter((c) =>
                      c.name.toLowerCase().includes(comboSearch.toLowerCase())
                    );
                    return filtered.length > 0 ? (
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                        {filtered.map((combo) => (
                          <ComboCard key={combo.id} combo={combo} />
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center h-40 text-gray-400 gap-2">
                        <span className="text-3xl">🎁</span>
                        <p className="text-sm">{t('noComboFound')}</p>
                      </div>
                    );
                  })()}
                </>
              )}
            </div>
          ) : (
            <>
              {/* Combos Preview Section */}
              {!combosLoading && combos.length > 0 && (
                <div className="mb-8">
                  <div className="mb-4 flex items-center gap-2">
                    <h2 className="text-xl font-bold text-text">{t('specialCombos')}</h2>
                    <span className="text-sm text-text-subtle">({combos.length})</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                    {combos.slice(0, 4).map((combo) => (
                      <ComboCard key={combo.id} combo={combo} />
                    ))}
                  </div>
                </div>
              )}

              {loading ? (
                <PageLoading label={tCommon('loading')} />
              ) : (
                <>
                  <h2 className="text-xl font-bold text-gray-900 mb-4">{t('allProducts')}</h2>
              {products && displayedProducts.length === 0 ? (
                <div className="flex flex-col items-center gap-3 rounded-2xl bg-white py-14 text-gray-400 ring-1 ring-gray-100">
                  <span className="text-4xl" aria-hidden>🔍</span>
                  <p className="text-sm">{t('noMatchingProducts')}</p>
                  <button
                    onClick={clearFilters}
                    className="rounded-full bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-600 ring-1 ring-rose-100"
                  >
                    {t('clearFilters')}
                  </button>
                </div>
              ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {displayedProducts.map((product) => {
                  const stock = selectedStore ? stockByProductId[product.id] : undefined;
                  const stockKnown = stock !== undefined;
                  const outOfStock = stockKnown && stock === 0;
                  const lowStock = stockKnown && stock > 0 && stock <= 5;
                  const flashSale = flashSaleMap[product.id];
                  const pricing = getProductPricing(product);
                  const misconfigured = pricing.isMisconfiguredSizes;
                  const quickAddDisabled = addingId === product.id || outOfStock || misconfigured;

                  return (
                    <ProductCard
                      key={product.id}
                      product={product}
                      variant="grid"
                      flashSale={flashSale}
                      outOfStock={outOfStock}
                      onFlashSaleExpire={() => expireItem(product.id)}
                      footer={
                        selectedStore ? (
                          stockLoading && !stockKnown ? (
                            <p className="mt-1 text-xs text-text-subtle">{t('checkingStock')}</p>
                          ) : outOfStock ? (
                            <p className="mt-1 text-xs font-medium text-danger">{t('outOfStockAtBranch')}</p>
                          ) : lowStock ? (
                            <p className="mt-1 text-xs font-medium text-amber-700">{t('stockLeft', { count: stock })}</p>
                          ) : null
                        ) : null
                      }
                      action={
                        <Button
                          variant={outOfStock || misconfigured ? 'secondary' : 'primary'}
                          size="sm"
                          fullWidth
                          onClick={(e) => handleQuickAdd(e, product)}
                          disabled={quickAddDisabled}
                          loading={addingId === product.id}
                        >
                          {addingId === product.id
                            ? t('adding')
                            : outOfStock
                            ? t('outOfStock')
                            : misconfigured
                            ? t('sizeUnavailable', { defaultValue: 'Tạm chưa bán' })
                            : pricing.hasRealSizes
                            ? t('selectSize')
                            : t('addItem')}
                        </Button>
                      }
                    />
                  );
                })}
              </div>
              )}

              {/* Pagination */}
              {products && products.totalPages > 1 && (
                <div className="mt-8 flex justify-center gap-2">
                  <button
                    onClick={() => goToPage(page - 1)}
                    disabled={page === 1}
                    className="px-3 py-1.5 rounded border text-sm disabled:opacity-40 hover:bg-gray-100"
                  >
                    {tCommon('prev')}
                  </button>
                  {Array.from({ length: products.totalPages }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      onClick={() => goToPage(p)}
                      className={`px-3 py-1.5 rounded border text-sm ${p === page ? 'bg-rose-600 text-white border-rose-600' : 'hover:bg-gray-100'}`}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    onClick={() => goToPage(page + 1)}
                    disabled={page === products.totalPages}
                    className="px-3 py-1.5 rounded border text-sm disabled:opacity-40 hover:bg-gray-100"
                  >
                    {tCommon('next')}
                  </button>
                </div>
              )}
            </>
          )}
            </>
          )}
        </main>
      </div>
      <Footer />

      {sizePickerProduct && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 px-4 pb-4 sm:items-center" role="dialog" aria-modal="true" aria-label={t('selectSize', { defaultValue: 'Chọn size' })}>
          <div className="w-full max-w-md rounded-3xl bg-surface p-5 shadow-2xl border border-border">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">{t('selectSize', { defaultValue: 'Chọn size' })}</p>
                <h3 className="mt-1 text-lg font-bold text-text">{sizePickerProduct.name}</h3>
              </div>
              <button type="button" onClick={() => { setSizePickerProduct(null); setSelectedSize(null); }} className="inline-flex h-10 w-10 items-center justify-center rounded-full text-text-muted hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={tCommon('close')}>
                <FiX size={18} />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {(sizePickerProduct.sizes ?? []).filter((sz) => sz.isActive).map((size) => (
                <button
                  key={size.id}
                  type="button"
                  onClick={() => setSelectedSize(size)}
                  className={`min-h-11 rounded-xl border px-3 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selectedSize?.id === size.id ? 'border-primary bg-primary-soft text-primary' : 'border-border bg-surface text-text hover:border-primary/40'}`}
                >
                  <span>{size.label}</span>
                  <span className="ml-2 text-primary">{formatPrice(size.effectivePrice ?? sizePickerProduct.price)}</span>
                </button>
              ))}
            </div>

            <div className="mt-5 flex gap-3">
              <Button variant="secondary" fullWidth onClick={() => navigate(`/products/${sizePickerProduct.slug}`)}>{tCommon('viewDetail', { defaultValue: 'Xem chi tiết' })}</Button>
              <Button variant="primary" fullWidth onClick={handleAddSelectedSize} disabled={!selectedSize} loading={addingId === sizePickerProduct.id} leftIcon={<FiShoppingCart size={16} aria-hidden="true" />}>
                {t('addItem')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
