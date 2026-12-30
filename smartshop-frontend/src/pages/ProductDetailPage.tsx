import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  FiArrowLeft, FiChevronRight, FiMapPin, FiShare2, FiShoppingBag,
} from 'react-icons/fi';
import { productService, categoryService } from '../services/productService';
import { cartService } from '../services/cartService';
import { storeService } from '../services/storeService';
import { productImageService } from '../services/productImageService';
import { flashSaleService } from '../services/flashSaleService';
import { useAuthStore } from '../store/authStore';
import { useStoreSelectionStore } from '../store/useStoreSelectionStore';
import type { CategoryDto, ProductDetailDto, ProductImageDto, SizeWithPrice } from '../types/product';
import type { FlashSaleItemDto } from '../types/flashSale';
import type { StockInfo } from '../types/store';
import RecommendationCarousel from '../components/RecommendationCarousel';
import ProductReviews from '../components/ProductReviews';
import { usePageMeta } from '../hooks/usePageMeta';
import { useAuthGate } from '../hooks/useAuthGate';
import { PageLoading } from '../components/ui';
import ProductDetailLayout from '../components/ProductDetailLayout';
import ExpandableDescription from '../components/ExpandableDescription';
import StoreSelectorModal from '../components/StoreSelectorModal';
import ImageGallery from '../components/ImageGallery';
import WishlistButton from '../components/WishlistButton';
import { CountdownTimer } from '../components/CountdownTimer';
import { Badge, PriceTag } from '../components/ui';
import { getImageUrl } from '../utils/imageUrl';
import { formatPrice } from '../utils/formatters';
import { getProductPricing } from '../utils/productPricing';
import { getProductAvailability } from '../utils/productAvailability';
import { isCutoutImage } from '../config/site';

const SIZE_TYPE_LABEL_KEYS: Record<string, string> = {
  DrinkSize: 'sizeTypeDrink',
  FoodPortion: 'sizeTypeFood',
  MealSize: 'sizeTypeMeal',
  Custom: 'sizeTypeCustom',
};

export default function ProductDetailPage() {
  const { t } = useTranslation(['product', 'toast', 'common']);
  const { t: tToast } = useTranslation('toast');
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { refreshCartCount } = useAuthStore();
  const { selectedStore, fetchStores } = useStoreSelectionStore();

  const [product, setProduct] = useState<ProductDetailDto | null>(null);
  usePageMeta({ title: product?.name });
  const requireAuth = useAuthGate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [addingToCart, setAddingToCart] = useState(false);

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [stockInfo, setStockInfo] = useState<StockInfo | null>(null);
  const [stockLoading, setStockLoading] = useState(false);
  const [storeModalOpen, setStoreModalOpen] = useState(false);

  const [selectedSizeId, setSelectedSizeId] = useState<string | null>(null);
  const [sizeStockById, setSizeStockById] = useState<Record<string, number>>({});
  const [sizeStockLoading, setSizeStockLoading] = useState(false);
  const [hasSizeStockData, setHasSizeStockData] = useState(false);

  const [images, setImages] = useState<ProductImageDto[]>([]);
  const [imagesLoading, setImagesLoading] = useState(false);

  // flashSaleMap: key = sizeId (ProductSize.Id) for sized products, '' for non-sized
  const [flashSaleMap, setFlashSaleMap] = useState<Record<string, FlashSaleItemDto & { remainingSeconds: number }>>({});

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setImagesLoading(true);
    setSelectedSizeId(null);

    const flashSalePromise = flashSaleService.getActive(1, 100).catch(() => null);

    productService
      .getProductBySlug(slug, selectedStore?.id)
      .then(async (prod) => {
        setProduct(prod);
        // Tự chọn sẵn size active đầu tiên để CTA sẵn sàng và không hiện nhắc chọn size khi vừa mở trang.
        const firstActiveSize = (prod.sizes ?? []).find((sz) => sz.isActive);
        if (prod.hasSizes && firstActiveSize) {
          setSelectedSizeId(firstActiveSize.id);
        }

        const [imgs, fsResult] = await Promise.all([
          productImageService.getImages(prod.id).catch(() => []),
          flashSalePromise,
        ]);

        setImages(imgs);
        setImagesLoading(false);

        if (fsResult) {
          const map: Record<string, FlashSaleItemDto & { remainingSeconds: number }> = {};
          for (const fs of fsResult.items) {
            for (const item of fs.items) {
              if (item.productId !== prod.id) continue;
              const key = item.sizeId ?? '';
              if (!map[key] || item.salePrice < map[key].salePrice) {
                map[key] = { ...item, remainingSeconds: fs.remainingSeconds };
              }
            }
          }
          setFlashSaleMap(map);
        }
      })
      .catch(() => { setError(t('productNotFound')); setImagesLoading(false); })
      .finally(() => setLoading(false));

    fetchStores().catch(() => {});
    categoryService.getCategories().then(setCategories).catch(() => setCategories([]));
  }, [slug, selectedStore?.id, fetchStores, t]);

  useEffect(() => {
    if (!product || !selectedStore) {
      setStockInfo(null);
      setSizeStockById({});
      setHasSizeStockData(false);
      return;
    }
    setStockLoading(true);
    storeService
      .getProductStock(selectedStore.id, product.id)
      .then(setStockInfo)
      .catch(() => setStockInfo(null))
      .finally(() => setStockLoading(false));

    if (product.hasSizes) {
      setSizeStockLoading(true);
      storeService
        .getProductSizeStock(selectedStore.id, product.id)
        .then((items) => {
          setSizeStockById(
            items.reduce<Record<string, number>>((acc, item) => {
              acc[item.sizeId] = item.quantity;
              return acc;
            }, {}),
          );
          setHasSizeStockData(true);
        })
        .catch(() => { setSizeStockById({}); setHasSizeStockData(false); })
        .finally(() => setSizeStockLoading(false));
    } else {
      setSizeStockById({});
      setHasSizeStockData(false);
    }
  }, [product, selectedStore]);

  const availability = product
    ? getProductAvailability({
        product,
        stockInfo,
        stockLoading,
        sizeStockById,
        sizeStockLoading,
        selectedSizeId,
        hasSizeStockData,
      })
    : null;

  const maxQuantity = availability?.maxQuantity ?? 99;
  useEffect(() => {
    setQuantity((q) => Math.min(Math.max(1, q), maxQuantity));
  }, [maxQuantity]);

  if (loading) {
    return <PageLoading fullScreen label={t('common:loading')} />;
  }

  if (error || !product || !availability) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-text-muted">{error ?? t('productNotFound')}</p>
        <Link to="/products" className="inline-flex min-h-11 items-center gap-2 text-primary hover:text-primary-hover">
          <FiArrowLeft size={18} />
          {t('backToList')}
        </Link>
      </div>
    );
  }

  const selectedSize: SizeWithPrice | null = selectedSizeId
    ? product.sizes.find((sz) => sz.id === selectedSizeId) ?? null
    : null;

  const activeFlashSaleItem = availability.showSizeSelector && selectedSizeId
    ? flashSaleMap[selectedSizeId]
    : !product.hasSizes
      ? flashSaleMap['']
      : undefined;

  const pricing = getProductPricing(product);
  const displayPrice = (() => {
    if (activeFlashSaleItem) return activeFlashSaleItem.salePrice;
    if (availability.showSizeSelector && selectedSize) return selectedSize.effectivePrice ?? product.price;
    return pricing.displayPrice;
  })();
  const strikePrice = (() => {
    if (activeFlashSaleItem) return product.price > displayPrice ? product.price : null;
    if (availability.showSizeSelector && selectedSize) return product.price > displayPrice ? product.price : null;
    return pricing.strikePrice;
  })();
  const discountPercent = strikePrice ? Math.round(((strikePrice - displayPrice) / strikePrice) * 100) : 0;

  const category = categories.find((c) => c.id === product.categoryId);
  const cutout = isCutoutImage(product.imageUrl);
  const sizeTypeKey = product.sizeType ? SIZE_TYPE_LABEL_KEYS[product.sizeType] : undefined;

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: product.name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success(t('shareCopied'));
    } catch {
      toast.error(t('shareFailed'));
    }
  };

  const handleAddToCart = async () => {
    if (!availability.canPurchase) return;
    if (
      !requireAuth({
        type: 'product',
        productId: product.id,
        quantity,
        sizeId: selectedSizeId ?? undefined,
        redirectTo: '/cart',
      })
    )
      return;
    setAddingToCart(true);
    try {
      await cartService.addToCart(product.id, quantity, selectedSizeId ?? undefined);
      refreshCartCount();
      toast.success(tToast('addToCartSuccess'));
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { errors?: string[] } } })?.response?.data?.errors?.[0];
      toast.error(msg ?? tToast('addToCartFailed'));
    } finally {
      setAddingToCart(false);
    }
  };

  const handleBuyNow = async () => {
    if (!availability.canPurchase) return;
    if (
      !requireAuth({
        type: 'product',
        productId: product.id,
        quantity,
        sizeId: selectedSizeId ?? undefined,
        redirectTo: '/checkout',
      })
    )
      return;
    setAddingToCart(true);
    try {
      await cartService.addToCart(product.id, quantity, selectedSizeId ?? undefined);
      refreshCartCount();
      navigate('/checkout');
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { errors?: string[] } } })?.response?.data?.errors?.[0];
      toast.error(msg ?? tToast('addToCartFailed'));
      setAddingToCart(false);
    }
  };

  const disabled = addingToCart || !availability.canPurchase;
  const quantityStepper = (
    <div className="inline-flex h-11 items-center overflow-hidden rounded-xl border border-border bg-surface">
      <button
        type="button"
        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
        disabled={quantity <= 1 || !availability.canPurchase}
        className="h-11 w-11 cursor-pointer text-lg font-semibold text-text-muted hover:bg-primary-soft hover:text-primary disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={t('decrease', { ns: 'common', defaultValue: 'Giảm' })}
      >
        −
      </button>
      <span className="w-10 text-center text-sm font-bold text-text" aria-live="polite">{quantity}</span>
      <button
        type="button"
        onClick={() => setQuantity((q) => Math.min(maxQuantity, q + 1))}
        disabled={quantity >= maxQuantity || !availability.canPurchase}
        className="h-11 w-11 cursor-pointer text-lg font-semibold text-text-muted hover:bg-primary-soft hover:text-primary disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={t('increase', { ns: 'common', defaultValue: 'Tăng' })}
      >
        +
      </button>
    </div>
  );

  const breadcrumbNode = (
    <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1.5 text-xs text-text-muted">
      <Link
        to="/products"
        className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-surface ring-1 ring-border text-text hover:text-primary md:hidden"
        aria-label={t('backToList')}
      >
        <FiArrowLeft size={16} aria-hidden="true" />
      </Link>
      <Link to="/" className="hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {t('breadcrumbHome')}
      </Link>
      <FiChevronRight size={13} aria-hidden="true" className="shrink-0 opacity-60" />
      {category ? (
        <>
          <Link
            to={`/products?categoryId=${category.id}`}
            className="max-w-[9rem] truncate hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {category.name}
          </Link>
          <FiChevronRight size={13} aria-hidden="true" className="shrink-0 opacity-60" />
        </>
      ) : null}
      <span className="min-w-0 flex-1 truncate font-medium text-text" aria-current="page">{product.name}</span>
    </nav>
  );

  const heroNode = (
    <div className="rounded-3xl border-2 border-white bg-surface p-4 shadow-[0_14px_36px_-20px_rgba(190,18,60,0.28)] sm:p-6 md:grid md:grid-cols-[minmax(0,42%)_minmax(0,1fr)] md:items-start md:gap-8">
      {/* Media Gallery */}
      <div className="md:sticky md:top-4">
        {imagesLoading ? (
          <div className="bg-[#fbf6f2] dark:bg-surface-sunken rounded-2xl aspect-square animate-pulse" />
        ) : images.length > 0 ? (
          <ImageGallery
            images={images}
            productName={product.name}
            badge={
              <>
                {activeFlashSaleItem ? (
                  <Badge variant="sale" size="sm" className="font-bold">{t('flashSale')}</Badge>
                ) : discountPercent > 0 ? (
                  <Badge variant="sale" size="sm" className="font-bold">-{discountPercent}%</Badge>
                ) : null}
                {sizeTypeKey && t(sizeTypeKey, { defaultValue: '' }) && (
                  <Badge variant="accent" size="sm">{t(sizeTypeKey)}</Badge>
                )}
              </>
            }
          />
        ) : product.imageUrl ? (
          <div className="bg-[#fbf6f2] dark:bg-surface-sunken rounded-2xl aspect-square flex items-center justify-center overflow-hidden ring-1 ring-border/60">
            <img
              src={getImageUrl(product.imageUrl)}
              alt={product.name}
              className={`h-full w-full ${cutout ? 'object-contain p-4' : 'object-cover'}`}
            />
          </div>
        ) : (
          <div className="bg-[#fbf6f2] dark:bg-surface-sunken rounded-2xl aspect-square flex items-center justify-center text-text-subtle">
            <FiShoppingBag size={44} aria-hidden="true" />
          </div>
        )}
      </div>

      {/* Thông tin & hành động */}
      <div className="mt-4 flex min-w-0 flex-col md:mt-0">
        <div className="flex items-start justify-between gap-2">
          <h1 className="text-xl font-extrabold leading-snug text-text sm:text-2xl">{product.name}</h1>
          <div className="flex shrink-0 items-center gap-1" data-no-card-press>
            <WishlistButton productId={product.id} className="h-10 w-10 bg-primary-soft/70 text-primary" />
            <button
              type="button"
              onClick={handleShare}
              aria-label={t('share')}
              title={t('share')}
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-primary-soft/70 text-primary transition hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <FiShare2 size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <PriceTag price={displayPrice} originalPrice={strikePrice} size="lg" showDiscount className="mt-0" />
          {sizeTypeKey && t(sizeTypeKey, { defaultValue: '' }) && (
            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
              {t(sizeTypeKey)}
            </span>
          )}
          {availability.showSizeSelector && (
            <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-primary ring-1 ring-rose-200">
              {t('sizeOptions', { sizes: availability.activeSizes.map((s) => s.label).join(' · ') })}
            </span>
          )}
        </div>

        {activeFlashSaleItem && (
          <div className="mt-2 inline-flex w-fit items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1 text-xs font-medium text-orange-800 ring-1 ring-orange-200">
            <span aria-hidden="true">⚡</span>
            <span>{t('flashSale')}</span>
            <span className="opacity-50">·</span>
            <span>{t('flashSaleEnds')}</span>
            <CountdownTimer
              remainingSeconds={activeFlashSaleItem.remainingSeconds}
              onExpire={() => setFlashSaleMap((m) => {
                const n = { ...m };
                delete n[activeFlashSaleItem.sizeId ?? ''];
                return n;
              })}
              className="font-bold text-orange-700"
            />
          </div>
        )}

        {/* Trạng thái chi nhánh / tồn kho — ẩn khi không có dữ liệu */}
        <div className="mt-3 text-sm">
          {!selectedStore ? (
            <button
              type="button"
              onClick={() => setStoreModalOpen(true)}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 font-semibold text-amber-800 hover:text-amber-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <FiMapPin size={15} aria-hidden="true" />
              {t('selectBranchForStock')}
            </button>
          ) : availability.isMisconfiguredSizes ? (
            <span className="inline-flex items-center rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
              {t('sizeUnavailable')}
            </span>
          ) : availability.isOutOfStock ? (
            <span className="inline-flex items-center rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-primary ring-1 ring-rose-200">
              {t('temporarilyUnavailableAtBranch')}
            </span>
          ) : stockLoading || (availability.showSizeSelector && sizeStockLoading) ? (
            <span className="text-text-muted">{t('checkingStock')}</span>
          ) : stockInfo && availability.availableQuantity !== null ? (
            <span className="text-emerald-700 font-medium">
              {t('inStockAt', { store: selectedStore.name, count: availability.availableQuantity })}
            </span>
          ) : null}
        </div>

        {product.description && (
          <ExpandableDescription text={product.description} className="mt-3" />
        )}

        {/* Khối chọn size: ẩn hoàn toàn nếu không có size active */}
        {availability.showSizeSelector && (
          <div className="mt-5 rounded-2xl border border-border bg-surface-muted/30 p-3.5">
            <p className="mb-2.5 text-xs font-bold uppercase tracking-[0.14em] text-text-subtle">
              {t('selectSize')} <span className="text-primary">*</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {availability.activeSizes.map((sz) => {
                const active = selectedSizeId === sz.id;
                const sizeStock = hasSizeStockData ? sizeStockById[sz.id] ?? 0 : null;
                return (
                  <button
                    key={sz.id}
                    type="button"
                    onClick={() => setSelectedSizeId(active ? null : sz.id)}
                    className={`min-h-11 min-w-[84px] cursor-pointer rounded-xl border-2 px-3 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      active
                        ? 'border-primary bg-gradient-to-r from-rose-600 to-amber-500 text-white shadow-sm'
                        : 'border-border bg-surface text-text hover:border-primary/50 hover:text-primary'
                    }`}
                    aria-pressed={active}
                  >
                    <span className="block">{sz.label}</span>
                    {sizeStock !== null && (
                      <span className={`block text-[10px] font-medium ${active ? 'text-white/90' : sizeStock > 0 ? 'text-emerald-700' : 'text-primary'}`}>
                        {sizeStockLoading ? '...' : sizeStock > 0 ? t('stockRemaining', { count: sizeStock }) : t('outOfStock')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {availability.needsSizeSelection && (
              <p className="mt-2 text-xs font-medium text-amber-800">{t('selectSizeBeforeAdd')}</p>
            )}
            {selectedSizeId && availability.selectedSizeStock !== null && (
              <p className={`mt-2 text-xs font-medium ${availability.selectedSizeStock > 0 ? 'text-emerald-700' : 'text-primary'}`}>
                {availability.selectedSizeStock > 0
                  ? t('selectedSizeStock', { count: availability.selectedSizeStock, store: selectedStore?.name ?? t('common:branch') })
                  : t('selectedSizeOutOfStock')}
              </p>
            )}
          </div>
        )}

        {availability.availableQuantity !== null && availability.availableQuantity > 0 && availability.availableQuantity <= 5 && (
          <span className="mt-3 inline-block w-fit rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-800">
            {t('lowStock')}
          </span>
        )}

        {/* CTA desktop/tablet */}
        <div className="mt-6 hidden md:block">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-text-subtle">{t('quantity')}</p>
          <div className="flex items-center gap-3">
            {quantityStepper}
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={disabled}
              className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl border-2 border-primary px-4 text-sm font-bold text-primary transition hover:bg-primary-soft disabled:cursor-not-allowed disabled:border-stone-200 disabled:bg-stone-100 disabled:text-stone-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {addingToCart ? t('adding') : t('addToCart')}
            </button>
            <button
              type="button"
              onClick={handleBuyNow}
              disabled={disabled}
              className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl bg-gradient-to-r from-rose-600 via-rose-500 to-amber-500 px-4 text-sm font-bold text-white shadow-lg shadow-rose-900/15 transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:from-stone-200 disabled:via-stone-200 disabled:to-stone-200 disabled:text-stone-400 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t('buyNow')}
            </button>
          </div>
          {!availability.canPurchase && (
            <p className="mt-2 text-xs font-medium text-primary">
              {availability.isMisconfiguredSizes
                ? t('sizeUnavailable')
                : availability.needsSizeSelection
                  ? t('selectSizeBeforeAdd')
                  : t('temporarilyUnavailableAtBranch')}
            </p>
          )}
        </div>
      </div>
    </div>
  );

  const stickyBarNode = (
    <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px))] z-30 border-t border-border bg-surface/95 px-3 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] shadow-[0_-8px_24px_rgba(28,25,23,0.08)] backdrop-blur md:hidden">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          {quantityStepper}
          <div className="text-right">
            <p className="text-[11px] text-text-subtle">{t('quantity')}: {quantity}</p>
            <p className="text-base font-extrabold text-primary">{formatPrice(displayPrice * quantity)}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleAddToCart}
            disabled={disabled}
            className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl border-2 border-primary text-sm font-bold text-primary disabled:cursor-not-allowed disabled:border-stone-200 disabled:bg-stone-100 disabled:text-stone-400"
          >
            {addingToCart ? t('adding') : t('addToCart')}
          </button>
          <button
            type="button"
            onClick={handleBuyNow}
            disabled={disabled}
            className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl bg-gradient-to-r from-rose-600 via-rose-500 to-amber-500 text-sm font-bold text-white shadow-md shadow-rose-900/15 disabled:cursor-not-allowed disabled:from-stone-200 disabled:via-stone-200 disabled:to-stone-200 disabled:text-stone-400 disabled:shadow-none"
          >
            {t('buyNow')}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <ProductDetailLayout
      breadcrumb={breadcrumbNode}
      stickyBar={stickyBarNode}
      storeModal={<StoreSelectorModal isOpen={storeModalOpen} onClose={() => setStoreModalOpen(false)} />}
    >
      {heroNode}
      <ProductReviews productId={product.id} />
      <RecommendationCarousel productId={product.id} />
    </ProductDetailLayout>
  );
}
