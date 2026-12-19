import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { productService } from '../../services/productService';
import type { ProductDto } from '../../types/product';

// Nhiều dòng quà/giải có thể cùng hiện select: chỉ gọi API sản phẩm một lần.
let productCache: Promise<ProductDto[]> | null = null;

function loadProducts(): Promise<ProductDto[]> {
  productCache ??= productService
    .getAdminProducts({ page: 1, pageSize: 200, isActiveFilter: true })
    .then((result) => result.items)
    .catch(() => {
      productCache = null;
      return [] as ProductDto[];
    });
  return productCache;
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
}

/** Dropdown chọn sản phẩm thay cho nhập Guid bằng tay. */
export function ProductSelect({ value, onChange, className, placeholder }: Props) {
  const { t } = useTranslation('admin');
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void loadProducts().then((items) => {
      if (!active) return;
      setProducts(items);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  // Giữ lại id cũ nếu sản phẩm không nằm trong trang đầu / đã ngừng bán.
  const missing = value.length > 0 && !products.some((product) => product.id === value);

  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={className}
      disabled={loading}
    >
      <option value="">{loading ? t('common:loading') : placeholder ?? t('selectProductPlaceholder')}</option>
      {missing && <option value={value}>{value}</option>}
      {products.map((product) => (
        <option key={product.id} value={product.id}>
          {product.name}
        </option>
      ))}
    </select>
  );
}
