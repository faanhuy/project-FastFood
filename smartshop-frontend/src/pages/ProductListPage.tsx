import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { categoryService, productService } from '../services/productService';
import { catalogService } from '../services/catalogService';
import { cartService } from '../services/cartService';
import { storeService } from '../services/storeService';
import { useFlashSaleStore } from '../store/useFlashSaleStore';
import { useAuthStore } from '../store/authStore';
import { useStoreSelectionStore } from '../store/useStoreSelectionStore';
import type { CategoryDto, PagedResult, ProductDto } from '../types/product';
import type { CatalogItemDto } from '../types/catalog';
import { FiSearch, FiCpu } from 'react-icons/fi';
import AISearchBar from '../components/AISearchBar';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { Button, PageLoading } from '../components/ui';
import ProductCard from '../components/ProductCard';
import ComboCard from '../components/ComboCard';
import { usePageMeta } from '../hooks/usePageMeta';
import { useAuthGate } from '../hooks/useAuthGate';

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
  const [loading, setLoading] = useState(false);
  const [combosLoading, setCombosLoading] = useState(false);
  const [stockLoading, setStockLoading] = useState(false);
  const [stockByProductId, setStockByProductId] = useState<Record<string, number>>({});
  const [addingId, setAddingId] = useState<string | null>(null);
  const [showComboView, setShowComboView] = useState(false);
  const [comboSearch, setComboSearch] = useState('');

  const { flashSaleMap, fetchIfStale, expireItem } = useFlashSaleStore();

  useEffect(() => {
    fetchIfStale();
  }, [fetchIfStale]);

  useEffect(() => {
    categoryService.getCategories().then(setCategories).catch(console.error);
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
        storeId: selectedStore?.id,
        priceMin,
        priceMax,
      })
      .then(setProducts)
      .catch(() => setProducts(null))
      .finally(() => setLoading(false));
  }, [page, categoryId, search, sortBy, selectedStore, priceMin, priceMax]);

  useEffect(() => {
    const visibleProducts = products?.items ?? [];
    if (!selectedStore || visibleProducts.length === 0) {
      setStockByProductId({});
      return;
    }

    let cancelled = false;
    setStockLoading(true);
    storeService
      .getBulkStock(selectedStore.id, visibleProducts.map((p) => p.id))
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
  }, [products, selectedStore]);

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

  const handleQuickAdd = async (e: React.MouseEvent, product: ProductDto) => {
    e.preventDefault(); // không navigate vào detail page
    if (!requireAuth({ type: 'product', productId: product.id, quantity: 1, redirectTo: '/cart' }))
      return;
    if (product.hasSizes) {
      toast(tToast('selectSizeFirst'));
      navigate(`/products/${product.slug}`);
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

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar>
        <div className="flex items-center gap-2">
          {aiMode ? (
            <AISearchBar onClose={() => setAiMode(false)} />
          ) : (
            <form onSubmit={handleSearch} className="flex-1 relative">
              <input
                className="w-full border border-gray-300 rounded-lg pl-4 pr-10 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-400"
                placeholder={t('searchPlaceholder')}
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
              <button
                type="submit"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-rose-600"
              >
                <FiSearch size={18} />
              </button>
            </form>
          )}
          <button
            onClick={() => setAiMode(!aiMode)}
            title={aiMode ? t('product:aiSearchPlaceholder') : t('product:aiSearching')}
            className={`shrink-0 flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
              aiMode
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-white text-rose-600 border-rose-300 hover:bg-rose-50'
            }`}
          >
            <FiCpu size={14} />
            AI
          </button>
        </div>
      </Navbar>

      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 md:flex-row md:gap-6">
        {/* Sidebar Categories — mobile: dải chip cuộn ngang, desktop: cột dọc */}
        <aside className="md:w-48 md:shrink-0">
          <h3 className="mb-2 font-semibold text-gray-700 md:mb-3">{t('categoryHeader')}</h3>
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
              <div className="border-t border-gray-100 pt-4">
                <h3 className="mb-2 font-semibold text-gray-700">{t('specialCombos')}</h3>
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
          <div className="mb-6 rounded-3xl bg-gradient-to-r from-rose-600 via-red-500 to-amber-500 px-6 py-7 text-white shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-rose-100">{t('bannerTag')}</p>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{t('bannerTitle')}</h1>
            <p className="mt-2 max-w-2xl text-sm text-rose-50 sm:text-base">{t('bannerSub')}</p>
          </div>

          {/* Toolbar: result count + sort */}
          <div className="mb-4 flex items-center justify-between gap-4 flex-wrap">
            <span className="text-sm text-gray-500">
              {products && t('showingItems', { current: products.items.length, total: products.totalCount })}
            </span>
            <div className="flex items-center gap-1.5 flex-wrap justify-end">
              <span className="text-sm text-gray-500 hidden sm:inline mr-1">{tCommon('sortBy')}</span>

              {/* Pill: Mới */}
              <button
                onClick={() => handleSortChange(0)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors
                  ${sortBy === 0
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-white text-gray-600 border-gray-300 hover:border-rose-400 hover:text-rose-600'}`}
              >
                {t('sortNewest')}
              </button>

              {/* Pill: Bán chạy */}
              <button
                onClick={() => handleSortChange(5)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors
                  ${sortBy === 5
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-white text-gray-600 border-gray-300 hover:border-rose-400 hover:text-rose-600'}`}
              >
                {t('sortBestSeller')}
              </button>

              {/* Combo: Giá */}
              <select
                value={[1, 2].includes(sortBy) ? sortBy : ''}
                onChange={(e) => e.target.value !== '' && handleSortChange(Number(e.target.value))}
                className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer
                  ${[1, 2].includes(sortBy)
                    ? 'border-rose-600 text-rose-600 bg-rose-50'
                    : 'border-gray-300 text-gray-600 bg-white hover:border-rose-400 hover:text-rose-600'}`}
              >
                <option value="" disabled>{t('sortPrice')}</option>
                <option value={1}>{t('sortPriceAsc')}</option>
                <option value={2}>{t('sortPriceDesc')}</option>
              </select>

              {/* Combo: Tên */}
              <select
                value={[3, 4].includes(sortBy) ? sortBy : ''}
                onChange={(e) => e.target.value !== '' && handleSortChange(Number(e.target.value))}
                className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer
                  ${[3, 4].includes(sortBy)
                    ? 'border-rose-600 text-rose-600 bg-rose-50'
                    : 'border-gray-300 text-gray-600 bg-white hover:border-rose-400 hover:text-rose-600'}`}
              >
                <option value="" disabled>{t('sortName')}</option>
                <option value={3}>{t('sortNameAZ')}</option>
                <option value={4}>{t('sortNameZA')}</option>
              </select>
            </div>

            <div className="flex w-full flex-wrap items-center gap-1.5">
              <span className="mr-1 text-sm text-gray-500">{t('priceFilter')}</span>
              {PRICE_RANGES.map((range) => {
                const selected = priceMin === range.min && priceMax === range.max;
                return (
                  <button
                    key={range.key}
                    onClick={() => handlePriceRange(range.min, range.max)}
                    aria-pressed={selected}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      selected
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-gray-300 bg-white text-gray-600 hover:border-rose-400 hover:text-rose-600'
                    }`}
                  >
                    {t(`price_${range.key}`)}
                  </button>
                );
              })}
              {selectedStore && (
                <button
                  onClick={handleToggleInStock}
                  aria-pressed={inStockOnly}
                  className={`ml-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    inStockOnly
                      ? 'border-green-600 bg-green-600 text-white'
                      : 'border-gray-300 bg-white text-gray-600 hover:border-green-500 hover:text-green-600'
                  }`}
                >
                  {t('inStockOnly')}
                </button>
              )}
              {inStockOnly && (
                <span className="text-xs text-gray-400">{t('inStockThisPage')}</span>
              )}
            </div>
          </div>

          {/* Combo View Mode */}
          {showComboView ? (
            <div>
              <div className="mb-5 flex items-center gap-3 flex-wrap">
                <h2 className="text-xl font-bold text-gray-900">{t('specialCombos')}</h2>
                <span className="text-sm text-gray-400">({combos.length} combo)</span>
                <div className="ml-auto relative">
                  <input
                    type="text"
                    value={comboSearch}
                    onChange={(e) => setComboSearch(e.target.value)}
                    placeholder={t('searchCombo')}
                    className="border border-gray-300 rounded-lg pl-3 pr-8 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 w-52"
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
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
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
                <div className="mb-10">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-xl font-bold text-gray-900">{t('specialCombos')}</h2>
                    <button
                      onClick={handleToggleComboView}
                      className="text-sm text-amber-600 hover:text-amber-700 font-medium hover:underline"
                    >
                      {t('viewAllCombos', { count: combos.length })} →
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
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
                  const stock = selectedStore ? stockByProductId[product.id] : null;
                  const outOfStock = stock === 0;
                  const quickAddDisabled = addingId === product.id || outOfStock || stockLoading;
                  const flashSale = flashSaleMap[product.id];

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
                          <p
                            className={`mt-1 text-xs ${
                              outOfStock ? 'text-red-500' : 'text-green-600'
                            }`}
                          >
                            {stockLoading && stock === undefined
                              ? t('checkingStock')
                              : outOfStock
                              ? t('outOfStockAtBranch')
                              : t('stockLeft', { count: stock ?? 0 })}
                          </p>
                        ) : null
                      }
                      action={
                        <Button
                          variant="primary"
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
                            : product.hasSizes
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
    </div>
  );
}
