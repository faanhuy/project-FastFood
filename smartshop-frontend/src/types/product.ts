export interface ProductDto {
  id: string;
  name: string;
  description: string;
  price: number;
  originalPrice: number;
  slug: string;
  imageUrl: string | null;
  isActive: boolean;
  categoryId: string;
  createdAt: string;
  hasSizes: boolean;
  /**
   * SizeType enum values:
   * - "DrinkSize" (0): Đồ uống
   * - "FoodPortion" (1): Khẩu phần ăn
   * - "MealSize" (2): Suất ăn / Combo
   * - "Custom" (3): Tùy chỉnh
   */
  sizeType: string | null;
  effectivePrice: number | null;
  promotionCoefficient: number | null;
  promotionEndsAt: string | null;
  /** Giá theo từng size (chỉ có ở các trang danh sách khi sản phẩm có size). */
  sizes?: SizeWithPrice[] | null;
}

export interface SizeWithPrice {
  id: string;
  label: string;
  displayOrder: number;
  isActive: boolean;
  effectivePrice: number | null;
}

export interface ProductDetailDto extends ProductDto {
  sizes: SizeWithPrice[];
  effectivePrice: number;
}

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
}

export interface PagedResult<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CreateProductRequest {
  name: string;
  description: string;
  price: number;
  originalPrice?: number;
  categoryId: string;
  slug: string;
  imageUrl?: string | null;
  hasSizes?: boolean;
  sizeType?: string | null;
}

export interface UpdateProductRequest {
  name: string;
  description: string;
  price: number;
  originalPrice?: number | null;
  imageUrl: string | null;
  hasSizes?: boolean;
  sizeType?: string | null;
}

export interface ImportRowError {
  row: number;
  field: string;
  message: string;
}

export interface BulkImportResult {
  created: number;
  failed: number;
  errors: ImportRowError[];
}

export interface ProductImageDto {
  id: string;
  productId: string;
  imageUrl: string;
  isPrimary: boolean;
  sortOrder: number;
}

export interface BulkActionResult {
  succeeded: number;
  failed: number;
  errors: { itemId: string; message: string }[];
}
