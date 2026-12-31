import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { FiChevronDown, FiSearch, FiX } from 'react-icons/fi';
import { productService } from '../../services/productService';
import type { ProductDto } from '../../types/product';
import { formatPrice } from '../../utils/formatters';
import { getImageUrl } from '../../utils/imageUrl';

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
  disabled?: boolean;
}

/** Combobox chọn sản phẩm có tìm kiếm, ảnh thu nhỏ, tên và giá. */
export function ProductSelect({
  value,
  onChange,
  className,
  placeholder,
  disabled = false,
}: Props) {
  const { t } = useTranslation('admin');
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [position, setPosition] = useState<{ top: number; left: number; width: number } | null>(
    null,
  );
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const close = () => setOpen(false);
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const selected = products.find((product) => product.id === value);
  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return products.slice(0, 60);
    return products
      .filter((product) => product.name.toLowerCase().includes(keyword))
      .slice(0, 60);
  }, [products, query]);

  const openPanel = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.max(rect.width, 300);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    let top = rect.bottom + 6;
    const estimatedHeight = 320;
    if (top + estimatedHeight > window.innerHeight - 8) {
      top = Math.max(8, rect.top - estimatedHeight - 6);
    }
    setPosition({ top, left, width });
    setOpen(true);
  };

  const handleSelect = (product: ProductDto) => {
    onChange(product.id);
    setQuery('');
    setOpen(false);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled || loading}
        onClick={() => {
          if (open) setOpen(false);
          else openPanel();
        }}
        className={`flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-gray-300 bg-white px-3 text-left text-sm text-gray-700 outline-none transition-colors hover:border-rose-300 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:opacity-60 ${
          className ?? ''
        }`}
      >
        {loading ? (
          <span className="text-gray-400">{t('common:loading')}</span>
        ) : selected ? (
          <span className="flex min-w-0 items-center gap-2">
            {selected.imageUrl ? (
              <img
                src={getImageUrl(selected.imageUrl)}
                alt=""
                className="h-6 w-6 shrink-0 rounded-md object-cover"
              />
            ) : (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-gray-100 text-xs">
                🍔
              </span>
            )}
            <span className="truncate font-medium">{selected.name}</span>
            <span className="shrink-0 text-xs text-rose-600">{formatPrice(selected.price)}</span>
          </span>
        ) : value ? (
          <span className="truncate font-mono text-xs text-gray-500">{value}</span>
        ) : (
          <span className="truncate text-gray-400">
            {placeholder ?? t('selectProductPlaceholder')}
          </span>
        )}
        <span className="flex shrink-0 items-center gap-1">
          {value && !disabled && (
            <span
              role="button"
              tabIndex={0}
              onClick={(event) => {
                event.stopPropagation();
                onChange('');
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.stopPropagation();
                  onChange('');
                }
              }}
              className="rounded-md p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              aria-label={t('common:clear')}
            >
              <FiX size={13} />
            </span>
          )}
          <FiChevronDown size={14} className="text-gray-400" aria-hidden />
        </span>
      </button>

      {open &&
        position &&
        createPortal(
          <div
            ref={panelRef}
            style={{ top: position.top, left: position.left, width: position.width }}
            className="fixed z-[120] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl"
          >
            <div className="border-b border-gray-100 p-2">
              <div className="flex h-9 items-center gap-2 rounded-lg border border-gray-200 px-2.5">
                <FiSearch size={14} className="shrink-0 text-gray-400" aria-hidden />
                <input
                  autoFocus
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t('searchProductPlaceholder')}
                  className="min-w-0 flex-1 bg-transparent text-sm text-gray-700 outline-none placeholder:text-gray-400"
                />
              </div>
            </div>
            <div className="max-h-72 overflow-y-auto p-1.5">
              {loading ? (
                <p className="px-2 py-3 text-center text-xs text-gray-400">
                  {t('common:loading')}
                </p>
              ) : filtered.length === 0 ? (
                <p className="px-2 py-3 text-center text-xs text-gray-400">
                  {t('noProductFound')}
                </p>
              ) : (
                filtered.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => handleSelect(product)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-rose-50 ${
                      product.id === value ? 'bg-rose-50/70' : ''
                    }`}
                  >
                    {product.imageUrl ? (
                      <img
                        src={getImageUrl(product.imageUrl)}
                        alt=""
                        className="h-9 w-9 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-sm">
                        🍔
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-gray-800">
                        {product.name}
                      </span>
                      <span className="block text-xs text-rose-600">
                        {formatPrice(product.price)}
                      </span>
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
