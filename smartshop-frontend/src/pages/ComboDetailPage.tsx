import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FiArrowLeft, FiChevronRight, FiMapPin, FiShare2, FiShoppingBag } from 'react-icons/fi';
import { comboService } from '../services/comboService';
import { cartService } from '../services/cartService';
import { storeService } from '../services/storeService';
import { useAuthStore } from '../store/authStore';
import { useStoreSelectionStore } from '../store/useStoreSelectionStore';
import { formatPrice, formatDate } from '../utils/formatters';
import { getImageUrl } from '../utils/imageUrl';
import { getApiError } from '../utils/errorHandler';
import ProductDetailLayout from '../components/ProductDetailLayout';
import ExpandableDescription from '../components/ExpandableDescription';
import StoreSelectorModal from '../components/StoreSelectorModal';
import ImageGallery from '../components/ImageGallery';
import ProductReviews from '../components/ProductReviews';
import RecommendationCarousel from '../components/RecommendationCarousel';
import { Badge, PriceTag, PageLoading } from '../components/ui';
import { usePageMeta } from '../hooks/usePageMeta';
import { useAuthGate } from '../hooks/useAuthGate';
import type { ComboDto } from '../types/promotion';
import type { StockInfo } from '../types/store';
import type { ProductImageDto } from '../types/product';

export default function ComboDetailPage() {
  const { t } = useTranslation(['product', 'toast', 'common']);
  const requireAuth = useAuthGate();
  const { id } = useParams<{ id: string }>();
  const { status, refreshCartCount } = useAuthStore();
  const { selectedStore, fetchStores } = useStoreSelectionStore();

  const [combo, setCombo] = useState<ComboDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [storeModalOpen, setStoreModalOpen] = useState(false);

  // Tồn kho của từng sản phẩm trong combo (key = productId)
  const [itemStock, setItemStock] = useState<Record<string, StockInfo | null>>({});
  const [stockLoading, setStockLoading] = useState(false);

  usePageMeta({ title: combo?.title });

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    comboService
      .getComboById(id)
      .then(setCombo)
      .catch(() => setError(t('comboNotFound')))
      .finally(() => setLoading(false));
  }, [id, t]);

  const items = useMemo(() => combo?.items ?? [], [combo]);
  const itemIds = useMemo(() => Array.from(new Set(items.map((i) => i.productId))), [items]);

  // Ảnh combo (dùng trực tiếp imageUrl nếu không có image nào)
  const comboImages: ProductImageDto[] = useMemo(() => {
    if (!combo?.imageUrl) return [];
    return [{ id: combo.id, productId: combo.id, imageUrl: combo.imageUrl, isPrimary: true, sortOrder: 0 }];
  }, [combo]);

  useEffect(() => {
    fetchStores().catch(() => {});
  }, [fetchStores]);

  useEffect(() => {
    if (!selectedStore || itemIds.length === 0) {
      setItemStock({});
      setStockLoading(false);
      return;
    }
    let cancelled = false;
    setStockLoading(true);
    Promise.all(
      itemIds.map(async (productId) => {
        try {
          const stock = await storeService.getProductStock(selectedStore.id, productId);
          return [productId, stock] as const;
        } catch {
          return [productId, null] as const;
        }
      }),
    ).then((results) => {
      if (cancelled) return;
      setItemStock(Object.fromEntries(results));
      setStockLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedStore, itemIds]);

  if (status === 'loading') {
    return <PageLoading fullScreen label={t('common:loading')} />;
  }

  if (loading) {
    return <PageLoading fullScreen label={t('common:loading')} />;
  }

  if (error || !combo) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-text-muted">{error ?? t('comboNotFound')}</p>
        <Link to="/products" className="inline-flex min-h-11 items-center gap-2 text-primary hover:text-primary-hover">
          <FiArrowLeft size={18} />
          {t('backToList')}
        </Link>
      </div>
    );
  }

  // ---------- Derived data ----------
  const isActive = combo.isCurrentlyActive && combo.isActive;
  const realtimeOriginal = combo.currentOriginalPrice > 0 ? combo.currentOriginalPrice : combo.originalPrice;
  const discountPercent =
    realtimeOriginal > combo.salePrice ? Math.round(((realtimeOriginal - combo.salePrice) / realtimeOriginal) * 100) : 0;
  const displayPrice = combo.salePrice;
  const strikePrice = realtimeOriginal > displayPrice ? realtimeOriginal : null;

  const hasStockMissing = itemIds.some((pid) => itemStock[pid] === null);
  const hasStockZero = items.some((it) => {
    const stock = itemStock[it.productId];
    return stock !== undefined && stock !== null && stock.quantity === 0;
  });
  const totalAvailable = items.reduce((sum, it) => {
    const stock = itemStock[it.productId];
    return sum + (stock ? stock.quantity : 0);
  }, 0);

  // Combo chỉ mua được khi có dữ liệu tồn kho của mọi món và mọi món đều còn hàng
  const canPurchase =
    !!combo && isActive && items.length > 0 && !!selectedStore && !stockLoading && !hasStockMissing && !hasStockZero;

  const disabled = adding || !isActive || !canPurchase;

  // Nhãn nút CTA: khi không thể mua (thiếu/hết tồn kho, chưa chọn chi nhánh, combo không hoạt động) hiển thị rõ lý do
  const ctaLabel = adding
    ? t('adding')
    : !isActive
      ? t('comboInactiveMessage')
      : !canPurchase
        ? (!selectedStore
            ? t('selectBranchForStock')
            : stockLoading
              ? t('checkingStock')
              : hasStockMissing
                ? t('noStockInfo')
                : t('outOfStockAtBranch'))
        : t('addComboToCart');

  let validityText = '';
  if (combo.startsAt) {
    validityText = t('from', { date: formatDate(combo.startsAt) });
    if (combo.endsAt) {
      validityText += ` ${t('to', { date: formatDate(combo.endsAt!) })}`;
    } else {
      validityText += ` ${t('noExpiry')}`;
    }
  }
  const now = new Date();
  const endDate = combo.endsAt ? new Date(combo.endsAt) : null;
  const daysLeft = endDate ? Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) : 0;
  const daysLeftText = daysLeft > 0 ? t('daysRemaining', { count: daysLeft }) : '';

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: combo.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success(t('shareCopied'));
    } catch {
      toast.error(t('shareFailed'));
    }
  };

  const handleAddToCart = async () => {
    if (!combo || !canPurchase) return;
    if (!requireAuth({ type: 'combo', comboId: combo.id, quantity: 1, redirectTo: '/cart' })) return;
    setAdding(true);
    try {
      await cartService.addComboToCart(combo.id, 1);
      refreshCartCount();
      toast.success(t('toast:comboAddedToCart', { name: combo.name }));
    } catch (err) {
      toast.error(getApiError(err, t('toast:comboAddFailed')));
    } finally {
      setAdding(false);
    }
  };

  // ---------- Derived UI nodes ----------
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
      <span className="min-w-0 flex-1 truncate font-medium text-text" aria-current="page">{combo.title}</span>
    </nav>
  );

  const heroNode = (
    <div className="rounded-3xl border-2 border-white bg-surface p-4 shadow-[0_14px_36px_-20px_rgba(190,18,60,0.28)] sm:p-6 lg:grid lg:grid-cols-[minmax(0,42%)_minmax(0,1fr)] lg:items-start lg:gap-8">
      {/* Media Gallery */}
      <div className="lg:sticky lg:top-4">
        {comboImages.length > 0 ? (
          <ImageGallery
            images={comboImages}
            productName={combo.title}
            badge={
              discountPercent > 0 ? (
                <Badge variant="sale" size="sm" className="font-bold">-{discountPercent}%</Badge>
              ) : null
            }
          />
        ) : combo.imageUrl ? (
          <div className="group bg-[#fbf6f2] dark:bg-surface-sunken rounded-2xl aspect-square flex items-center justify-center overflow-hidden ring-1 ring-border/60">
            <img src={getImageUrl(combo.imageUrl)} alt={combo.title} className="h-full w-full object-contain transition-transform duration-300 ease-out group-hover:scale-[1.03]" />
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
          <h1 className="text-xl font-extrabold leading-snug text-text sm:text-2xl">{combo.title}</h1>
          <div className="flex shrink-0 items-center gap-1" data-no-card-press>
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
        <div className="flex items-center gap-2 mb-2">
          {isActive ? (
            <span className="inline-block bg-green-100 text-green-700 text-xs font-semibold px-3 py-1 rounded-full">
              {t('comboActive')}
            </span>
          ) : (
            <span className="inline-block bg-gray-100 text-gray-600 text-xs font-semibold px-3 py-1 rounded-full">
              {t('comboInactive')}
            </span>
          )}
        </div>

        <div className="mt-3 flex items-baseline gap-3 flex-wrap">
          <PriceTag price={displayPrice} originalPrice={strikePrice} size="lg" showDiscount className="mt-0" />
        </div>

        {/* Đoạn giới thiệu ngắn (mô tả combo) */}
        {combo.description ? (
          <div className="mt-4 rounded-2xl border border-border bg-surface/60 p-4">
            <ExpandableDescription text={combo.description} />
          </div>
        ) : null}

        {/* Các món trong combo dưới dạng chip */}
        {items.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {items.map((item) => (
              <span
                key={item.id}
                className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-primary ring-1 ring-rose-200"
              >
                {item.sizeLabel ? `${item.productName} (${item.sizeLabel})` : item.productName}
                <span className="opacity-60">{t('itemQuantity', { count: item.quantity })}</span>
              </span>
            ))}
          </div>
        )}

        {/* Thông tin hiệu lực & tồn kho */}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {validityText ? <p className="text-text-muted">{validityText}</p> : null}
          {daysLeftText ? <p className="font-medium text-orange-600">{daysLeftText}</p> : null}
          {!selectedStore ? (
            <button
              type="button"
              onClick={() => setStoreModalOpen(true)}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 font-semibold text-amber-800 hover:text-amber-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <FiMapPin size={15} aria-hidden="true" />
              {t('selectBranchForStock')}
            </button>
          ) : stockLoading ? (
            <span className="text-text-muted">{t('checkingStock')}</span>
          ) : hasStockMissing ? (
            <span className="text-text-muted">{t('noStockInfo')}</span>
          ) : hasStockZero ? (
            <span className="inline-flex items-center rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-primary ring-1 ring-rose-200">
              {t('outOfStockAtBranch')}
            </span>
          ) : (
            <span className="text-emerald-700 font-medium">
              {t('inStockAt', { store: selectedStore.name, count: totalAvailable })}
            </span>
          )}
        </div>

        {/* CTA desktop/tablet */}
        <div className="mt-6 hidden lg:block">
          <button
            type="button"
            onClick={handleAddToCart}
            disabled={disabled}
            className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl bg-gradient-to-r from-rose-600 via-rose-500 to-amber-500 px-4 text-sm font-bold text-white shadow-lg shadow-rose-900/15 transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:from-stone-200 disabled:via-stone-200 disabled:to-stone-200 disabled:text-stone-400 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {ctaLabel}
          </button>
        </div>
      </div>
    </div>
  );

  // Tổng giá của các món (giá lẻ) để so với giá combo
  const totalUnitValue = items.reduce((sum, it) => sum + it.currentUnitPrice * it.quantity, 0);

  const itemsNode = (
    <>
      {items.length > 0 && (
        <div className="mt-8">
          <h2 className="text-2xl font-bold text-text mb-4">{t('itemsInCombo')}</h2>
          {/* Combo Breakdown Cards / Soft Pill Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-border bg-gradient-to-b from-surface to-primary-soft/20 p-4 transition-colors hover:border-primary/40"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft/70 text-primary">
                    <FiShoppingBag size={18} aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-text">{item.productName}</p>
                    {item.sizeLabel && (
                      <p className="text-xs text-text-subtle mt-0.5">{t('sizeLabel', { label: item.sizeLabel })}</p>
                    )}
                  </div>
                  <span className="text-sm font-medium text-text-muted shrink-0">
                    {t('itemQuantity', { count: item.quantity })}
                  </span>
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <span className="text-sm font-bold text-primary">{formatPrice(item.currentUnitPrice)}</span>
                  {item.currentUnitPrice !== item.unitPriceSnapshot && (
                    <span className="text-xs text-text-subtle line-through">
                      {formatPrice(item.unitPriceSnapshot)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
          {/* Tổng kết giá trị combo (giá lẻ vs giá combo nếu có) */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface p-4 text-sm">
            <span className="text-text-muted">
              {t('itemsTotal')}: {formatPrice(totalUnitValue)}
            </span>
            {totalUnitValue !== displayPrice && (
              <span className="font-semibold text-primary">
                {t('comboPrice')}: {formatPrice(displayPrice)}
              </span>
            )}
          </div>
        </div>
      )}
    </>
  );

  const stickyBarNode = (
    <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px))] z-30 border-t border-border bg-surface/95 px-3 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] shadow-[0_-8px_24px_rgba(28,25,23,0.08)] backdrop-blur md:hidden">
      <div className="flex items-center justify-between gap-2">
        <div className="text-right">
          <p className="text-[11px] text-text-subtle">{t('price')}: {formatPrice(displayPrice)}</p>
          <p className="text-base font-extrabold text-primary">{formatPrice(displayPrice)}</p>
        </div>
        <button
          type="button"
          onClick={handleAddToCart}
          disabled={disabled}
          className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl border-2 border-primary text-sm font-bold text-primary disabled:cursor-not-allowed disabled:border-stone-200 disabled:bg-stone-100 disabled:text-stone-400"
        >
          {adding ? t('adding') : ctaLabel}
        </button>
      </div>
    </div>
  );

  // Chỉ render 1 khối Đánh giá + 1 khối Sản phẩm gợi ý (dùng productId của món đầu tiên)
  const reviewProductId = items[0]?.productId ?? null;

  return (
    <ProductDetailLayout
      breadcrumb={breadcrumbNode}
      stickyBar={stickyBarNode}
      storeModal={<StoreSelectorModal isOpen={storeModalOpen} onClose={() => setStoreModalOpen(false)} />}
    >
      {heroNode}
      {itemsNode}
      {reviewProductId ? (
        <>
          <ProductReviews productId={reviewProductId} />
          <RecommendationCarousel productId={reviewProductId} />
        </>
      ) : null}
    </ProductDetailLayout>
  );
}
