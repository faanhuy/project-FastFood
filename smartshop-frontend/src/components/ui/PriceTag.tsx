import type { HTMLAttributes } from 'react';
import { formatPrice } from '../../utils/formatters';
import { Badge } from './Badge';

export type PriceTagSize = 'sm' | 'md' | 'lg';

export interface PriceTagProps extends HTMLAttributes<HTMLDivElement> {
  price: number;
  originalPrice?: number | null;
  size?: PriceTagSize;
  /** Hiển thị badge phần trăm giảm giá. Mặc định tắt. */
  showDiscount?: boolean;
}

const currentPriceClasses: Record<PriceTagSize, string> = {
  sm: 'text-sm',
  md: 'text-base',
  lg: 'text-2xl',
};

const originalPriceClasses: Record<PriceTagSize, string> = {
  sm: 'text-xs',
  md: 'text-sm',
  lg: 'text-base',
};

export const PriceTag = ({
  price,
  originalPrice,
  size = 'md',
  showDiscount = false,
  className = '',
  ...props
}: PriceTagProps) => {
  const hasDiscount =
    typeof originalPrice === 'number' && originalPrice > price;
  const discountPercent = hasDiscount
    ? Math.round((1 - price / originalPrice) * 100)
    : 0;

  return (
    <div
      {...props}
      className={`flex flex-wrap items-baseline gap-x-2 gap-y-0.5 ${className}`}
    >
      <span
        className={`font-bold text-primary ${currentPriceClasses[size]}`}
      >
        {formatPrice(price)}
      </span>
      {hasDiscount && showDiscount && discountPercent > 0 && (
        <Badge variant="sale" size="sm">
          -{discountPercent}%
        </Badge>
      )}
      {hasDiscount && (
        <del
          className={`text-text-subtle line-through ${originalPriceClasses[size]}`}
        >
          {formatPrice(originalPrice)}
        </del>
      )}
    </div>
  );
};
