import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ProductDto } from '../types/product';
import type { FlashSaleItemDto } from '../types/flashSale';
import { getImageUrl } from '../utils/imageUrl';
import { Badge, PriceTag } from './ui';
import { FlashSaleBadge } from './FlashSaleBadge';
import WishlistButton from './WishlistButton';

export type ProductCardVariant = 'grid' | 'compact' | 'carousel';

export interface ProductCardProps {
  product: ProductDto;
  variant?: ProductCardVariant;
  flashSale?: (FlashSaleItemDto & { remainingSeconds: number }) | null;
  /** Nút hành động (thêm giỏ, chọn ngay...). Nằm trên lớp link phủ card. */
  action?: ReactNode;
  /** Dòng phụ dưới giá (tồn kho theo chi nhánh...). */
  footer?: ReactNode;
  outOfStock?: boolean;
  onFlashSaleExpire?: () => void;
  className?: string;
}

const variantClasses: Record<ProductCardVariant, string> = {
  grid: 'p-3 sm:p-4 rounded-2xl border border-gray-100 shadow-sm',
  compact: 'p-3 rounded-xl border border-gray-100 shadow-sm',
  carousel: 'w-48 shrink-0 p-3 rounded-xl border border-gray-100 shadow-sm',
};

const nameClasses: Record<ProductCardVariant, string> = {
  grid: 'text-sm font-semibold text-text line-clamp-2',
  compact: 'text-sm font-medium text-text line-clamp-2',
  carousel: 'text-xs font-medium text-text line-clamp-2 leading-snug',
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
  const displayPrice = flashSale
    ? flashSale.salePrice
    : (product.effectivePrice ?? product.price);

  /**
   * Giá gạch ngang: ưu tiên giá gốc khi có khuyến mãi/flash sale,
   * nếu không thì dùng originalPrice (giá niêm yết cao hơn).
   */
  const referencePrice = flashSale
    ? product.price
    : product.effectivePrice != null && product.effectivePrice < product.price
      ? product.price
      : product.originalPrice > product.price
        ? product.originalPrice
        : null;

  const cardClassName = [
    'relative isolate flex flex-col bg-white transition-all duration-200 group',
    'hover:shadow-lg hover:border-rose-200',
    variantClasses[variant],
    outOfStock ? 'opacity-75' : '',
    flashSale ? 'border-orange-200 ring-1 ring-orange-200' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={cardClassName}>
      {/* Link phủ toàn card: click được mọi vị trí, vẫn hỗ trợ bàn phím / tab mới / SEO. */}
      <Link
        to={`/products/${product.slug}`}
        aria-label={product.name}
        className="absolute inset-0 z-10 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      />

      <div className="relative flex flex-col flex-1">
        <div className="relative aspect-square bg-gray-100 rounded-lg overflow-hidden mb-3">
          {product.imageUrl ? (
            <img
              src={getImageUrl(product.imageUrl)}
              alt={product.name}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-contain"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-gray-300 text-4xl">
              🍔
            </span>
          )}

          <div className="absolute top-2 right-2 z-20">
            <WishlistButton
              productId={product.id}
              className="bg-white/90 shadow-sm wishlist-hover-only"
            />
          </div>

          {flashSale && (
            <div className="pointer-events-none absolute top-2 left-2 z-20 max-w-[calc(100%-3.5rem)]">
              <FlashSaleBadge item={flashSale} onExpire={onFlashSaleExpire} compact />
            </div>
          )}

          {outOfStock && !flashSale && (
            <Badge
              variant="inverse"
              size="sm"
              className="pointer-events-none absolute left-2 top-2 z-20"
            >
              {t('outOfStock')}
            </Badge>
          )}
        </div>

        <p className={nameClasses[variant]}>{product.name}</p>

        <div className="mt-2">
          <PriceTag
            price={displayPrice}
            originalPrice={referencePrice}
            size={variant === 'carousel' ? 'sm' : 'md'}
            showDiscount
          />
          {footer}
        </div>

        {action && <div className="relative z-20 mt-2">{action}</div>}
      </div>
    </div>
  );
}
