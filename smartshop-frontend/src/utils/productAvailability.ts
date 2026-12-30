import type { ProductDto, SizeWithPrice } from '../types/product';
import type { FlashSaleItemDto } from '../types/flashSale';
import type { StockInfo } from '../types/store';

export interface ProductAvailabilityInput {
  product: Pick<ProductDto, 'hasSizes' | 'sizes'>;
  stockInfo: StockInfo | null;
  stockLoading: boolean;
  sizeStockById: Record<string, number>;
  sizeStockLoading: boolean;
  selectedSizeId: string | null;
  hasSizeStockData: boolean;
}

export interface ProductAvailability {
  activeSizes: SizeWithPrice[];
  /** Chỉ hiện khối chọn size khi có ít nhất 1 size active. Combo cố định (hasSizes=false) ẩn hoàn toàn. */
  showSizeSelector: boolean;
  /** hasSizes=true nhưng không có size active: dữ liệu lỗi, chặn mua, hiện "Tạm chưa bán". */
  isMisconfiguredSizes: boolean;
  needsSizeSelection: boolean;
  selectedSizeStock: number | null;
  /** null = không có dữ liệu tồn kho (không chặn mua, không hiện "Còn 0"). */
  availableQuantity: number | null;
  isOutOfStock: boolean;
  canPurchase: boolean;
  maxQuantity: number;
}

/**
 * Nguồn chân lý duy nhất cho quy tắc "có bán được không" ở trang chi tiết.
 * Không chặn mua khi thiếu dữ liệu tồn kho; chỉ chặn khi biết chắc hết hàng (=== 0)
 * hoặc cấu hình size sai / chưa chọn size bắt buộc.
 */
export function getProductAvailability(input: ProductAvailabilityInput): ProductAvailability {
  const activeSizes = (input.product.sizes ?? []).filter((s) => s.isActive);
  const showSizeSelector = input.product.hasSizes && activeSizes.length > 0;
  const isMisconfiguredSizes = input.product.hasSizes && activeSizes.length === 0;

  const selectedSizeStock =
    showSizeSelector && input.selectedSizeId && input.hasSizeStockData
      ? input.sizeStockById[input.selectedSizeId] ?? 0
      : null;

  const availableQuantity = showSizeSelector
    ? selectedSizeStock
    : input.stockInfo?.quantity ?? null;

  const isOutOfStock = availableQuantity !== null && availableQuantity === 0;
  const needsSizeSelection = showSizeSelector && !input.selectedSizeId;
  const canPurchase = !isMisconfiguredSizes && !needsSizeSelection && !isOutOfStock;
  const maxQuantity = availableQuantity !== null && availableQuantity > 0 ? availableQuantity : 99;

  return {
    activeSizes,
    showSizeSelector,
    isMisconfiguredSizes,
    needsSizeSelection,
    selectedSizeStock,
    availableQuantity,
    isOutOfStock,
    canPurchase,
    maxQuantity,
  };
}

/** Dùng cho thẻ gợi ý / danh sách: đồng bộ nhãn "Tạm chưa bán" với nút hành động. */
export function isRecommendationPurchasable(
  product: Pick<ProductDto, 'hasSizes' | 'sizes'>,
  flashSale?: (FlashSaleItemDto & { remainingSeconds: number }) | null,
): boolean {
  const activeSizes = (product.sizes ?? []).filter((s) => s.isActive);
  const misconfigured = product.hasSizes && activeSizes.length === 0;
  const flashSoldOut = !!flashSale && flashSale.remainingStock === 0;
  return !misconfigured && !flashSoldOut;
}
