import type { ProductDto, SizeWithPrice } from '../types/product';

export interface ProductPricing {
  activeSizes: SizeWithPrice[];
  hasRealSizes: boolean;
  /** Sản phẩm có cờ hasSizes nhưng không có size active nào => dữ liệu lỗi, không thể mua đúng cách. */
  isMisconfiguredSizes: boolean;
  displayPrice: number;
  strikePrice: number | null;
  discountPercent: number;
  hasDifferentSizePrices: boolean;
  sizeLabels: string;
}

export function getProductPricing(product: Pick<ProductDto, 'price' | 'originalPrice' | 'effectivePrice' | 'hasSizes' | 'sizes'>): ProductPricing {
  const activeSizes = (product.sizes ?? []).filter((s) => s.isActive);
  const hasRealSizes = product.hasSizes && activeSizes.length > 0;
  const isMisconfiguredSizes = product.hasSizes && activeSizes.length === 0;

  const sizePrices = activeSizes.map((s) => s.effectivePrice ?? product.price);
  const minSizePrice = hasRealSizes ? Math.min(...sizePrices) : null;
  const maxSizePrice = hasRealSizes ? Math.max(...sizePrices) : null;
  const hasDifferentSizePrices = hasRealSizes && minSizePrice !== maxSizePrice;

  const basePrice = hasRealSizes ? (minSizePrice ?? product.price) : (product.effectivePrice ?? product.price);
  const displayPrice = basePrice;

  // Giá gạch / % giảm tính trên cùng một mức giá đang hiển thị.
  // Nếu các size khác giá nhau => chỉ hiển thị "Từ X", không gạch/không %.
  let strikePrice: number | null = null;
  if (!hasDifferentSizePrices) {
    if (hasRealSizes) {
      if (product.originalPrice > displayPrice) strikePrice = product.originalPrice;
      else if (product.price > displayPrice) strikePrice = product.price;
    } else {
      if (product.effectivePrice != null && product.effectivePrice < product.price) {
        strikePrice = product.price;
      } else if (product.originalPrice > product.price) {
        strikePrice = product.originalPrice;
      }
    }
  }

  const discountPercent = strikePrice ? Math.round(((strikePrice - displayPrice) / strikePrice) * 100) : 0;

  return {
    activeSizes,
    hasRealSizes,
    isMisconfiguredSizes,
    displayPrice,
    strikePrice,
    discountPercent,
    hasDifferentSizePrices,
    sizeLabels: activeSizes.map((s) => s.label).join(' · '),
  };
}
