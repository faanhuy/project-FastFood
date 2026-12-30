import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiChevronLeft, FiChevronRight, FiAlertCircle } from 'react-icons/fi';
import { aiService } from '../services/aiService';
import { cartService } from '../services/cartService';
import type { ProductDto } from '../types/product';
import { useFlashSaleMap } from '../hooks/useFlashSaleMap';
import { useAuthStore } from '../store/authStore';
import { useAuthGate } from '../hooks/useAuthGate';
import { isRecommendationPurchasable } from '../utils/productAvailability';
import ProductCard from './ProductCard';
import { Button } from './ui';

interface RecommendationCarouselProps {
  productId: string;
}

export default function RecommendationCarousel({ productId }: RecommendationCarouselProps) {
  const { t } = useTranslation('product');
  const { t: tToast } = useTranslation('toast');
  const navigate = useNavigate();
  const { refreshCartCount } = useAuthStore();
  const requireAuth = useAuthGate();
  const [addingId, setAddingId] = useState<string | null>(null);
  const [result, setResult] = useState<{
    productId: string;
    items: ProductDto[];
    errorMsg: string | null;
  } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const { flashSaleMap, expireItem } = useFlashSaleMap();

  useEffect(() => {
    let cancelled = false;
    aiService
      .getRecommendations(productId, 5)
      .then((items) => {
        if (!cancelled) setResult({ productId, items, errorMsg: null });
      })
      .catch((err) => {
        if (cancelled) return;
        setResult({
          productId,
          items: [],
          errorMsg: aiService.extractErrorMessage(err, t('recommendationsLoadFailed')),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [productId, t]);

  const isCurrent = result?.productId === productId;
  const loading = !isCurrent;
  const recommendations = isCurrent ? result.items : [];
  const errorMsg = isCurrent ? result.errorMsg : null;

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    updateScrollState();
    el.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', updateScrollState);
    return () => {
      el.removeEventListener('scroll', updateScrollState);
      window.removeEventListener('resize', updateScrollState);
    };
  }, [recommendations.length, updateScrollState]);

  const scroll = (dir: 'left' | 'right') => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: dir === 'left' ? -240 : 240, behavior: 'smooth' });
  };

  const handleQuickAdd = async (e: React.MouseEvent, product: ProductDto) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isRecommendationPurchasable(product, flashSaleMap[product.id])) return;
    if (product.hasSizes && (product.sizes ?? []).some((s) => s.isActive)) {
      navigate(`/products/${product.slug}`);
      return;
    }
    if (!requireAuth({ type: 'product', productId: product.id, quantity: 1, redirectTo: '/cart' })) return;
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

  if (loading) {
    return (
      <div className="mt-8">
        <h2 className="mb-3 text-base font-semibold text-text">{t('recommendedDishes')}</h2>
        <div className="flex gap-4 overflow-hidden">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-56 w-48 shrink-0 animate-pulse rounded-2xl bg-surface-sunken" />
          ))}
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="mt-8">
        <h2 className="mb-3 text-base font-semibold text-text">{t('recommendedDishes')}</h2>
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <FiAlertCircle size={15} className="shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      </div>
    );
  }

  if (recommendations.length === 0) return null;

  return (
    <div className="mt-8">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-base font-bold text-text">{t('recommendedDishes')}</h2>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => scroll('left')}
            disabled={!canScrollLeft}
            aria-label={t('scrollRecommendationsPrev')}
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-border bg-surface text-text-muted hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FiChevronLeft size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => scroll('right')}
            disabled={!canScrollRight}
            aria-label={t('scrollRecommendationsNext')}
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-border bg-surface text-text-muted hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FiChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="flex gap-4 overflow-x-auto pb-2" style={{ scrollbarWidth: 'none' }}>
        {recommendations.map((product) => {
          const fs = flashSaleMap[product.id];
          const purchasable = isRecommendationPurchasable(product, fs);
          return (
            <ProductCard
              key={product.id}
              product={product}
              variant="carousel"
              flashSale={fs}
              outOfStock={!purchasable}
              onFlashSaleExpire={() => expireItem(product.id)}
              action={
                <Button
                  variant="primary"
                  size="sm"
                  fullWidth
                  onClick={(e) => handleQuickAdd(e, product)}
                  disabled={!purchasable || addingId === product.id}
                  loading={addingId === product.id}
                >
                  {!purchasable
                    ? t('outOfStockAction')
                    : addingId === product.id
                      ? t('adding')
                      : product.hasSizes
                        ? t('selectSize')
                        : t('addItem')}
                </Button>
              }
            />
          );
        })}
      </div>
    </div>
  );
}
