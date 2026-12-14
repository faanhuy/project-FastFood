import { useEffect, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { FiChevronLeft, FiChevronRight, FiAlertCircle } from 'react-icons/fi';
import { aiService } from '../services/aiService';
import type { ProductDto } from '../types/product';
import { useFlashSaleMap } from '../hooks/useFlashSaleMap';
import ProductCard from './ProductCard';

interface RecommendationCarouselProps {
  productId: string;
}

export default function RecommendationCarousel({ productId }: RecommendationCarouselProps) {
  const { t } = useTranslation('product');
  /** Kết quả gắn với productId để biết khi nào dữ liệu còn cũ (không cần setState trong effect). */
  const [result, setResult] = useState<{
    productId: string;
    items: ProductDto[];
    errorMsg: string | null;
  } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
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

  const scroll = (dir: 'left' | 'right') => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: dir === 'left' ? -240 : 240, behavior: 'smooth' });
  };

  if (loading) {
    return (
      <div className="mt-8">
        <h2 className="text-base font-semibold text-gray-800 mb-3">{t('recommendedDishes')}</h2>
        <div className="flex gap-4 overflow-hidden">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="w-48 shrink-0 rounded-xl bg-gray-100 animate-pulse h-56" />
          ))}
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="mt-8">
        <h2 className="text-base font-semibold text-gray-800 mb-3">{t('recommendedDishes')}</h2>
        <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
          <FiAlertCircle size={15} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      </div>
    );
  }

  if (recommendations.length === 0) return null;

  return (
    <div className="mt-8">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-base font-semibold text-gray-800">{t('recommendedDishes')}</h2>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => scroll('left')}
            aria-label={t('scrollRecommendationsPrev')}
            className="p-1.5 rounded-lg border hover:bg-gray-50 text-gray-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <FiChevronLeft size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => scroll('right')}
            aria-label={t('scrollRecommendationsNext')}
            className="p-1.5 rounded-lg border hover:bg-gray-50 text-gray-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <FiChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex gap-4 overflow-x-auto pb-2"
        style={{ scrollbarWidth: 'none' }}
      >
        {recommendations.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            variant="carousel"
            flashSale={flashSaleMap[product.id]}
            onFlashSaleExpire={() => expireItem(product.id)}
          />
        ))}
      </div>
    </div>
  );
}
