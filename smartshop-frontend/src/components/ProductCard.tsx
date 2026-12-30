import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FiShoppingBag, FiStar } from 'react-icons/fi';
import type { ProductDto } from '../types/product';
import type { FlashSaleItemDto } from '../types/flashSale';
import { useTiltCard } from '../hooks/useTiltCard';
import { getImageUrl } from '../utils/imageUrl';
import { isCutoutImage } from '../config/site';
import { formatPrice } from '../utils/formatters';
import { getProductPricing } from '../utils/productPricing';
import { getProductSocialProof } from '../utils/socialProof';
import { Badge, PriceTag } from './ui';
import { FlashSaleBadge } from './FlashSaleBadge';
import WishlistButton from './WishlistButton';

export type ProductCardVariant = 'grid' | 'compact' | 'carousel';

export interface ProductCardProps {
  product: ProductDto;
  variant?: ProductCardVariant;
  flashSale?: (FlashSaleItemDto & { remainingSeconds: number }) | null;
  /** Nút hành động (thêm giỏ, chọn size...). Nằm trên lớp link phủ card. */
  action?: ReactNode;
  /** Dòng phụ dưới giá (tồn kho theo chi nhánh...). */
  footer?: ReactNode;
  outOfStock?: boolean;
  onFlashSaleExpire?: () => void;
  className?: string;
}

const variantClasses: Record<ProductCardVariant, string> = {
  grid: 'p-3 sm:p-4 rounded-2xl border border-border',
  compact: 'p-3 rounded-xl border border-border',
  carousel: 'w-48 shrink-0 p-3 rounded-xl border border-border',
};

const nameClasses: Record<ProductCardVariant, string> = {
  grid: 'text-sm font-semibold text-text line-clamp-2 min-h-[2.5rem]',
  compact: 'text-sm font-medium text-text line-clamp-2 min-h-[2.5rem]',
  carousel: 'text-xs font-medium text-text line-clamp-2 leading-snug min-h-[2rem]',
};

export default function ProductCard({
  product,
  variant = 'grid',
  flashSale,
  action,
  footer,
  outOfStock = false,
  onFlashSaleExpire,
  className = '',
}: ProductCardProps) {
  const { t } = useTranslation('product');
  const pricing = getProductPricing(product);
  const tilt = useTiltCard<HTMLDivElement>();
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const showImage = !!product.imageUrl?.trim() && failedImageUrl !== product.imageUrl;

  const displayPrice = flashSale ? flashSale.salePrice : pricing.displayPrice;
  // Flash sale: gạch giá gốc cùng mức (giá sản phẩm) để không trộn size.
  const strikePrice = flashSale
    ? (product.price > displayPrice ? product.price : null)
    : pricing.strikePrice;
  const discountPercent = strikePrice ? Math.round(((strikePrice - displayPrice) / strikePrice) * 100) : 0;
  const cutout = isCutoutImage(product.imageUrl);
  const socialProof = getProductSocialProof(product.id);
  const quickPeekLabel = pricing.hasRealSizes
    ? `${t('quickView', { defaultValue: 'Xem nhanh' })} · ${pricing.sizeLabels}`
    : t('quickView', { defaultValue: 'Xem nhanh' });

  const cardClassName = [
    'card-spotlight group relative isolate flex h-full flex-col justify-between bg-surface shadow-sm',
    variantClasses[variant],
    outOfStock ? 'opacity-90' : '',
    flashSale ? 'border-accent/30 ring-1 ring-accent/20' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={cardClassName} onPointerMove={tilt.onPointerMove} onPointerLeave={tilt.onPointerLeave}>
      <Link
        to={`/products/${product.slug}`}
        aria-label={product.name}
        className="absolute inset-0 z-10 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      />

      <div className="relative flex flex-1 flex-col justify-between">
        <div className="relative mb-3 aspect-square overflow-hidden rounded-xl bg-[#fbf6f2] dark:bg-surface-sunken">
          {showImage ? (
            <img
              src={getImageUrl(product.imageUrl)}
              alt={product.name}
              loading="lazy"
              decoding="async"
              onError={() => setFailedImageUrl(product.imageUrl)}
              className={`card-zoom-media h-full w-full transition-transform duration-[600ms] ease-out motion-reduce:transition-none ${cutout ? 'object-contain p-4 drop-shadow-[0_18px_20px_rgba(28,25,23,0.18)]' : 'object-cover'} ${outOfStock ? 'grayscale-[35%] brightness-90' : ''}`}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-rose-50 via-amber-50 to-orange-50 text-primary/60">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/80 shadow-sm ring-1 ring-rose-100">
                <FiShoppingBag size={26} aria-hidden="true" />
              </span>
              <span className="text-[11px] font-medium text-text-subtle">
                {t('imageUpdating', { defaultValue: 'Đang cập nhật ảnh' })}
              </span>
            </div>
          )}

          <div className="card-spotlight-glow pointer-events-none absolute inset-0 z-[1]" aria-hidden="true" />
          <div className="card-spotlight-shine pointer-events-none absolute inset-0 z-[2]" aria-hidden="true" />

          <div className="card-quick-peek pointer-events-none absolute inset-x-0 bottom-0 z-[3] bg-gradient-to-t from-black/55 via-black/20 to-transparent px-3 pb-3 pt-8">
            <p className="text-[11px] font-medium text-white/95">{quickPeekLabel}</p>
          </div>

          <div className="absolute right-2 top-2 z-[5]" data-no-card-press>
            <WishlistButton
              productId={product.id}
              className="bg-surface/90 shadow-sm backdrop-blur-sm wishlist-hover-only"
            />
          </div>

          {flashSale && (
            <div className="pointer-events-none absolute left-2 top-2 z-[5] max-w-[calc(100%-3.5rem)]">
              <FlashSaleBadge item={flashSale} onExpire={onFlashSaleExpire} compact />
            </div>
          )}

          {!flashSale && discountPercent > 0 && (
            <Badge variant="sale" size="sm" className="pointer-events-none absolute left-2 top-2 z-[5] font-bold">
              -{discountPercent}%
            </Badge>
          )}

          {outOfStock && !flashSale && (
            <Badge variant="inverse" size="sm" className="pointer-events-none absolute left-2 top-2 z-[5]">
              {t('outOfStock')}
            </Badge>
          )}

          {outOfStock && flashSale && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] bg-black/55 px-2 py-1.5 text-center text-[11px] font-semibold text-white">
              {t('outOfStock')}
            </div>
          )}
        </div>

        <p className={nameClasses[variant]}>{product.name}</p>

        {variant === 'grid' && (
          <p className="mt-1 flex items-center gap-1 text-[11px] text-text-muted">
            <FiStar size={11} className="fill-amber-400 text-amber-400" aria-hidden="true" />
            <span className="font-semibold text-text">{socialProof.rating}</span>
            <span aria-hidden="true">•</span>
            <span>{t('soldCount', { defaultValue: 'Đã bán {{count}}', count: socialProof.sold })}</span>
          </p>
        )}

        <div className="mt-2 flex flex-1 flex-col">
          {pricing.hasRealSizes && pricing.hasDifferentSizePrices && !flashSale ? (
            <p className="text-base font-bold leading-tight text-primary sm:text-lg">
              {t('fromPrice', { defaultValue: 'Từ {{price}}', price: formatPrice(displayPrice) })}
            </p>
          ) : (
            <PriceTag
              price={displayPrice}
              originalPrice={strikePrice}
              size={variant === 'carousel' ? 'sm' : 'md'}
              showDiscount={false}
            />
          )}

          {pricing.hasRealSizes ? (
            <p className="mt-1.5 text-xs text-text-muted">
              {t('sizeOptions', { defaultValue: 'Size: {{sizes}}', sizes: pricing.sizeLabels })}
            </p>
          ) : pricing.isMisconfiguredSizes ? (
            <p className="mt-1.5 text-xs font-medium text-amber-700">
              {t('sizeUnavailable', { defaultValue: 'Tạm chưa bán' })}
            </p>
          ) : (
            <div className="mt-1.5 min-h-[1rem]" aria-hidden="true" />
          )}

          {footer}
        </div>

        {action && <div className="card-action relative z-[11] mt-auto pt-3" data-no-card-press>{action}</div>}
      </div>
    </div>
  );
}
