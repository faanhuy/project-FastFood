import { useCallback, useEffect, useState, useRef } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { FiPlus, FiX } from 'react-icons/fi';
import {
  AdminDataTable,
  AdminFormDrawer,
  AdminPageLayout,
  AdminRowActions,
  FormField,
  useAdminConfirm,
  type AdminTableColumn,
} from '../../components/admin/ui';
import { promotionService } from '../../services/promotionService';
import { productService } from '../../services/productService';
import { sizeService } from '../../services/sizeService';
import { imageService } from '../../services/imageService';
import { getImageUrl } from '../../utils/imageUrl';
import ImageUploadField from '../../components/common/ImageUploadField';
import type {
  ComboSummaryDto,
  ComboDto,
  CreateComboRequest,
  CreateComboItemRequest,
} from '../../types/promotion';
import type { ProductDto } from '../../types/product';
import type { ProductSize } from '../../types/size';

interface ComboItemForm {
  productId: string;
  sizeId: string | null;
  quantity: string;
}

interface ItemSearchState {
  [key: number]: string;
}

interface ComboForm {
  name: string;
  title: string;
  description: string;
  imageUrl: string;
  salePrice: string;
  startsAt: string;
  endsAt: string;
  items: ComboItemForm[];
}

const FIELD_CLS =
  'h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition-colors placeholder:text-gray-400 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30';
const SMALL_FIELD_CLS =
  'h-9 w-full rounded-lg border border-gray-300 bg-white px-2.5 text-sm text-gray-700 outline-none transition-colors placeholder:text-gray-400 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30';

const defaultForm = (): ComboForm => ({
  name: '',
  title: '',
  description: '',
  imageUrl: '',
  salePrice: '',
  startsAt: '',
  endsAt: '',
  items: [],
});

function toDatetimeLocal(iso: string) {
  return iso ? iso.slice(0, 16) : '';
}

export default function AdminComboPage() {
  const { t } = useTranslation(['admin', 'common', 'toast']);
  const [combos, setCombos] = useState<ComboSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<ComboForm>(defaultForm);
  const [initialForm, setInitialForm] = useState<ComboForm>(defaultForm);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [itemSizes, setItemSizes] = useState<Record<number, ProductSize[]>>({});
  const [itemSearches, setItemSearches] = useState<ItemSearchState>({});
  const [activeDropdown, setActiveDropdown] = useState<number | null>(null);
  const dropdownRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const sizesCache = useRef<Record<string, ProductSize[]>>({});
  const { confirm, confirmDialog } = useAdminConfirm();

  const loadCombos = useCallback(async () => {
    setLoading(true);
    try {
      const result = await promotionService.getCombos();
      setCombos(result.items);
    } catch {
      toast.error(t('toast:comboLoadFailed'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadCombos();
    productService.getProducts({ page: 1, pageSize: 200 }).then((r) => setProducts(r.items));
  }, [loadCombos]);

  const loadSizesForItem = async (index: number, productId: string) => {
    if (!productId) return;
    try {
      if (!sizesCache.current[productId]) {
        sizesCache.current[productId] = await sizeService.getProductSizes(productId);
      }
      setItemSizes((prev) => ({ ...prev, [index]: sizesCache.current[productId] }));
    } catch {
      /* ignore */
    }
  };

  const openCreate = () => {
    const next = defaultForm();
    setEditingId(null);
    setForm(next);
    setInitialForm(next);
    setItemSizes({});
    setItemSearches({});
    setActiveDropdown(null);
    setShowForm(true);
  };

  const openEdit = async (id: string) => {
    try {
      const dto: ComboDto | null = await promotionService.getComboById(id);
      if (!dto) throw new Error('Not found');
      const next: ComboForm = {
        name: dto.name,
        title: dto.title,
        description: dto.description ?? '',
        imageUrl: dto.imageUrl,
        salePrice: String(dto.salePrice),
        startsAt: toDatetimeLocal(dto.startsAt),
        endsAt: dto.endsAt ? toDatetimeLocal(dto.endsAt) : '',
        items: dto.items.map((it) => ({
          productId: it.productId,
          sizeId: it.sizeId,
          quantity: String(it.quantity),
        })),
      };
      setEditingId(id);
      setForm(next);
      setInitialForm(next);
      const sizesMap: Record<number, ProductSize[]> = {};
      await Promise.all(
        dto.items.map(async (it, i) => {
          if (!sizesCache.current[it.productId]) {
            sizesCache.current[it.productId] = await sizeService.getProductSizes(it.productId);
          }
          sizesMap[i] = sizesCache.current[it.productId];
        }),
      );
      setItemSizes(sizesMap);
      setItemSearches({});
      setActiveDropdown(null);
      setShowForm(true);
    } catch {
      toast.error(t('toast:comboLoadOneFailed'));
    }
  };

  const handleDelete = (id: string, name: string) => {
    confirm({
      title: t('admin:delete'),
      message: t('admin:comboDeleteConfirm', { name }),
      variant: 'danger',
      confirmLabel: t('admin:delete'),
      onConfirm: async () => {
        try {
          await promotionService.deleteCombo(id);
          toast.success(t('toast:comboDeleted'));
          await loadCombos();
        } catch {
          toast.error(t('toast:comboDeleteFailed'));
        }
      },
    });
  };

  const addItem = () => {
    setForm((f) => ({ ...f, items: [...f.items, { productId: '', sizeId: null, quantity: '1' }] }));
  };

  const removeItem = (i: number) => {
    setForm((f) => ({ ...f, items: f.items.filter((_, idx) => idx !== i) }));
    // Re-index itemSizes
    setItemSizes((prev) => {
      const next: Record<number, ProductSize[]> = {};
      Object.entries(prev).forEach(([k, v]) => {
        const ki = Number(k);
        if (ki < i) next[ki] = v;
        else if (ki > i) next[ki - 1] = v;
      });
      return next;
    });
    // Re-index itemSearches
    setItemSearches((prev) => {
      const next: Record<number, string> = {};
      Object.entries(prev).forEach(([k, v]) => {
        const ki = Number(k);
        if (ki < i) next[ki] = v;
        else if (ki > i) next[ki - 1] = v;
      });
      return next;
    });
    if (activeDropdown === i) setActiveDropdown(null);
  };

  const updateItem = async (i: number, field: keyof ComboItemForm, value: string | null) => {
    setForm((f) => {
      const items = f.items.map((it, idx) => (idx === i ? { ...it, [field]: value } : it));
      return { ...f, items };
    });
    if (field === 'productId' && value) {
      await loadSizesForItem(i, value);
      setForm((f) => {
        const items = f.items.map((it, idx) => (idx === i ? { ...it, sizeId: null } : it));
        return { ...f, items };
      });
    }
  };

  const resetProductItem = (i: number) => {
    setForm((f) => {
      const items = f.items.map((it, idx) =>
        idx === i ? { ...it, productId: '', sizeId: null } : it
      );
      return { ...f, items };
    });
    setItemSearches((prev) => ({ ...prev, [i]: '' }));
    setActiveDropdown(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.title.trim() || !form.salePrice || !form.startsAt) {
      toast.error(t('toast:comboRequiredFields'));
      return;
    }
    if (form.items.length === 0) {
      toast.error(t('toast:comboMustHaveItem'));
      return;
    }

    const payload: CreateComboRequest = {
      name: form.name.trim(),
      title: form.title.trim(),
      description: form.description.trim() || null,
      imageUrl: form.imageUrl.trim(),
      salePrice: Number(form.salePrice),
      startsAt: new Date(form.startsAt).toISOString(),
      endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
      items: form.items.map(
        (it): CreateComboItemRequest => ({
          productId: it.productId,
          sizeId: it.sizeId || null,
          quantity: Number(it.quantity) || 1,
        }),
      ),
    };

    setSaving(true);
    try {
      if (editingId) {
        await promotionService.updateCombo(editingId, payload);
        toast.success(t('toast:comboUpdated'));
      } else {
        await promotionService.createCombo(payload);
        toast.success(t('toast:comboCreated'));
      }
      setShowForm(false);
      loadCombos();
    } catch {
      toast.error(t('toast:comboSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const fmt = (n: number) => n.toLocaleString('vi-VN') + t('common:currency');
  const fmtDate = (s: string) => new Date(s).toLocaleDateString('vi-VN');

  // Helper: Filter products by search query
  const getFilteredProducts = (query: string): ProductDto[] => {
    if (!query.trim()) return products.slice(0, 8);
    const lowerQuery = query.toLowerCase();
    return products
      .filter((p) => p.name.toLowerCase().includes(lowerQuery))
      .slice(0, 8);
  };

  // Helper: Calculate original price
  const calculateOriginalPrice = (): number => {
    return form.items.reduce((acc, item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return acc;
      const qty = parseInt(item.quantity) || 1;
      return acc + product.price * qty;
    }, 0);
  };

  // Helper: Calculate discount percentage
  const calculateDiscountPercent = (): number => {
    const original = calculateOriginalPrice();
    if (original === 0) return 0;
    const salePrice = Number(form.salePrice) || 0;
    return Math.round(((original - salePrice) / original) * 100);
  };

  const originalPrice = calculateOriginalPrice();
  const discountPercent = calculateDiscountPercent();
  const hasValidItems = form.items.some((it) => {
    const product = products.find((p) => p.id === it.productId);
    return !!product;
  });
  const isDirty = JSON.stringify(form) !== JSON.stringify(initialForm);

  const columns: AdminTableColumn<ComboSummaryDto>[] = [
    {
      key: 'image',
      header: t('admin:colImage'),
      render: (c) =>
        c.imageUrl ? (
          <img
            src={getImageUrl(c.imageUrl)}
            alt={c.name}
            className="h-12 w-12 rounded-lg object-cover"
          />
        ) : (
          <div className="h-12 w-12 rounded-lg bg-gray-100" />
        ),
    },
    {
      key: 'name',
      header: t('admin:comboTitle'),
      filterType: 'text',
      filterValue: (c) => `${c.name} ${c.title}`,
      render: (c) => (
        <>
          <div className="font-medium text-gray-800">{c.name}</div>
          <div className="max-w-[260px] truncate text-xs text-gray-400">{c.title}</div>
        </>
      ),
    },
    {
      key: 'items',
      header: t('admin:comboItems'),
      align: 'center',
      headerClassName: 'text-center',
      className: 'text-center whitespace-nowrap text-gray-600',
      render: (c) => t('admin:itemCount', { count: c.itemCount }),
    },
    {
      key: 'price',
      header: t('admin:comboSalePrice'),
      align: 'right',
      headerClassName: 'text-right',
      className: 'text-right whitespace-nowrap',
      render: (c) => (
        <>
          <div className="font-semibold text-rose-600">{fmt(c.salePrice)}</div>
          <div className="text-xs text-gray-400 line-through">{fmt(c.originalPrice)}</div>
        </>
      ),
    },
    {
      key: 'time',
      header: t('admin:campaignTime'),
      filterType: 'text',
      filterValue: (c) => `${fmtDate(c.startsAt)} ${c.endsAt ? fmtDate(c.endsAt) : ''}`.trim(),
      render: (c) => (
        <div className="text-xs text-gray-600 whitespace-nowrap">
          <div>{fmtDate(c.startsAt)}</div>
          <div className="text-gray-400">
            {c.endsAt ? `→ ${fmtDate(c.endsAt)}` : `(${t('admin:noExpiry')})`}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: t('admin:status'),
      align: 'center',
      headerClassName: 'text-center',
      className: 'text-center',
      filterType: 'select',
      filterOptions: [
        { value: 'true', label: t('admin:comboRunning') },
        { value: 'false', label: t('admin:comboInactive') },
      ],
      filterValue: (c) => String(c.isCurrentlyActive),
      render: (c) => (
        <span
          className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
            c.isCurrentlyActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
          }`}
        >
          {c.isCurrentlyActive ? t('admin:comboRunning') : t('admin:comboInactive')}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('admin:actions'),
      align: 'right',
      headerClassName: 'text-right',
      className: 'text-right whitespace-nowrap',
      render: (c) => (
        <AdminRowActions
          actions={[
            { label: t('admin:edit'), onClick: () => openEdit(c.id), variant: 'edit' },
            {
              label: t('admin:delete'),
              onClick: () => handleDelete(c.id, c.name),
              variant: 'delete',
            },
          ]}
        />
      ),
    },
  ];

  return (
    <AdminPageLayout
      title={t('admin:manageCombo')}
      onRefresh={() => {
        void loadCombos();
      }}
      actions={
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
        >
          <FiPlus size={15} aria-hidden />
          {t('admin:addCombo')}
        </button>
      }
    >
      <p className="mb-3 text-sm text-gray-500">
        {t('admin:comboCount', { count: combos.length })}
      </p>

      <AdminDataTable
        columns={columns}
        data={combos}
        getRowId={(c) => c.id}
        isLoading={loading}
        emptyState={{
          title: t('admin:noCombo'),
          actionLabel: t('admin:addCombo'),
          onAction: openCreate,
        }}
      />

      <AdminFormDrawer
        open={showForm}
        onClose={() => setShowForm(false)}
        onSubmit={handleSubmit}
        title={editingId ? t('admin:editCombo') : t('admin:createCombo')}
        saving={saving}
        submitLabel={editingId ? t('common:update') : t('admin:createCombo')}
        cancelLabel={t('common:cancel')}
        isDirty={isDirty}
        widthClass="max-w-2xl"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label={t('admin:comboName')} required>
            <input
              className={FIELD_CLS}
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="combo-ga-lon"
              required
            />
          </FormField>
          <FormField label={t('admin:comboTitle')} required>
            <input
              className={FIELD_CLS}
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder={t('admin:comboNamePlaceholder')}
              required
            />
          </FormField>
        </div>

        <FormField label={t('admin:comboDescription')}>
          <textarea
            className="w-full resize-none rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 outline-none transition-colors placeholder:text-gray-400 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30"
            rows={2}
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            placeholder={t('admin:comboDescPlaceholder')}
          />
        </FormField>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <ImageUploadField
              currentUrl={form.imageUrl || null}
              onUploaded={(url) => setForm((f) => ({ ...f, imageUrl: url ?? '' }))}
              uploadFn={imageService.uploadComboImage}
            />
          </div>
          <FormField label={t('admin:comboSalePrice')} required>
            <input
              type="number"
              min={0}
              className={FIELD_CLS}
              value={form.salePrice}
              onChange={(e) => setForm((f) => ({ ...f, salePrice: e.target.value }))}
              required
            />
          </FormField>
        </div>

        {hasValidItems && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-gray-600">
                  {t('admin:originalPrice')}{' '}
                  <span className="font-semibold text-gray-800">{fmt(originalPrice)}</span>
                </div>
                <div className="mt-1 text-gray-600">
                  {t('admin:comboPrice')}{' '}
                  <span className="font-semibold text-gray-800">
                    {fmt(Number(form.salePrice) || 0)}
                  </span>
                </div>
              </div>
              {discountPercent > 0 && (
                <div className="text-right">
                  <div className="text-xl font-bold text-amber-600">{discountPercent}%</div>
                  <div className="text-xs text-gray-600">{t('admin:savings')}</div>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label={t('admin:comboStartsAt')} required>
            <input
              type="datetime-local"
              className={FIELD_CLS}
              value={form.startsAt}
              onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value }))}
              required
            />
          </FormField>
          <FormField label={t('admin:comboEndsAt')}>
            <input
              type="datetime-local"
              className={FIELD_CLS}
              value={form.endsAt}
              onChange={(e) => setForm((f) => ({ ...f, endsAt: e.target.value }))}
            />
          </FormField>
        </div>

        {/* Items */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700">{t('admin:comboItems')}</span>
            <button
              type="button"
              onClick={addItem}
              className="flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline"
            >
              <FiPlus size={12} aria-hidden /> {t('admin:addItemBtn')}
            </button>
          </div>

          {form.items.length === 0 && (
            <p className="text-xs italic text-gray-400">{t('admin:noItemsYet')}</p>
          )}

          <div className="space-y-3">
            {form.items.map((item, i) => {
              const selectedProduct = products.find((p) => p.id === item.productId);
              const filteredProducts = getFilteredProducts(itemSearches[i] ?? '');
              const isDropdownOpen = activeDropdown === i;
              const isProductSelected = item.productId !== '';

              return (
                <div
                  key={i}
                  className="rounded-xl border border-gray-200 bg-gray-50 p-3"
                >
                  {/* State A: Product not selected - Search input */}
                  {!isProductSelected ? (
                    <div className="flex items-start gap-3">
                      {/* Product search */}
                      <div className="flex-1">
                        <div className="relative">
                          <input
                            type="text"
                            className={SMALL_FIELD_CLS}
                            placeholder={t('admin:searchProductPlaceholder')}
                            value={itemSearches[i] ?? ''}
                            onChange={(e) => {
                              setItemSearches((prev) => ({ ...prev, [i]: e.target.value }));
                              setActiveDropdown(i);
                            }}
                            onFocus={() => setActiveDropdown(i)}
                          />

                          {/* Dropdown */}
                          {isDropdownOpen && (
                            <div
                              ref={(el) => {
                                if (el) dropdownRefs.current[i] = el;
                              }}
                              className="absolute left-0 right-0 top-full z-10 mt-1 max-h-40 overflow-y-auto rounded-lg border bg-white shadow-lg"
                            >
                              {filteredProducts.length === 0 ? (
                                <div className="px-3 py-2 text-xs text-gray-400">
                                  {t('admin:noProductFound')}
                                </div>
                              ) : (
                                filteredProducts.map((p) => (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => {
                                      updateItem(i, 'productId', p.id);
                                      setItemSearches((prev) => ({ ...prev, [i]: '' }));
                                      setActiveDropdown(null);
                                    }}
                                    className="flex w-full items-center gap-2 border-b px-3 py-2 text-left text-xs last:border-b-0 hover:bg-gray-100"
                                  >
                                    <img
                                      src={getImageUrl(p.imageUrl)}
                                      alt={p.name}
                                      className="h-6 w-6 rounded border border-gray-200 object-cover"
                                      onError={(e) => {
                                        (e.target as HTMLImageElement).src =
                                          'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%226%22 height=%226%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23D1D5DB%22 stroke-width=%222%22%3E%3Crect x=%222%22 y=%222%22 width=%2220%22 height=%2220%22 rx=%222%22/%3E%3C/svg%3E';
                                      }}
                                    />
                                    <div className="min-w-0 flex-1">
                                      <p className="truncate font-medium">{p.name}</p>
                                      <p className="text-gray-500">{fmt(p.price)}</p>
                                    </div>
                                  </button>
                                ))
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Delete button */}
                      <button
                        type="button"
                        onClick={() => removeItem(i)}
                        className="mt-0.5 shrink-0 text-gray-400 hover:text-red-500"
                      >
                        <FiX size={14} aria-hidden />
                      </button>
                    </div>
                  ) : (
                    /* State B: Product selected - Show thumbnail + name + reset */
                    <>
                      <div className="mb-3 flex items-center gap-3">
                        {selectedProduct && (
                          <div className="shrink-0">
                            <img
                              src={getImageUrl(selectedProduct.imageUrl)}
                              alt={selectedProduct.name}
                              className="h-7 w-7 rounded border border-gray-300 object-cover"
                              onError={(e) => {
                                (e.target as HTMLImageElement).src =
                                  'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%227%22 height=%227%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23D1D5DB%22 stroke-width=%222%22%3E%3Crect x=%222%22 y=%222%22 width=%2220%22 height=%2220%22 rx=%222%22/%3E%3C/svg%3E';
                              }}
                            />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-gray-800">
                            {selectedProduct?.name}
                          </p>
                          <p className="text-xs text-gray-500">
                            {fmt(selectedProduct?.price || 0)}
                          </p>
                        </div>

                        {/* Reset button */}
                        <button
                          type="button"
                          onClick={() => resetProductItem(i)}
                          className="shrink-0 text-gray-400 hover:text-red-500"
                        >
                          <FiX size={16} aria-hidden />
                        </button>
                      </div>

                      {/* Size & Quantity row */}
                      <div className="flex items-center gap-2">
                        <select
                          className={`${SMALL_FIELD_CLS} flex-1`}
                          value={item.sizeId ?? ''}
                          onChange={(e) => updateItem(i, 'sizeId', e.target.value || null)}
                        >
                          <option value="">{t('admin:noSize')}</option>
                          {(itemSizes[i] ?? []).map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.sizeLabel}
                            </option>
                          ))}
                        </select>

                        <input
                          type="number"
                          min={1}
                          placeholder="SL"
                          className={`${SMALL_FIELD_CLS} w-16`}
                          value={item.quantity}
                          onChange={(e) => updateItem(i, 'quantity', e.target.value)}
                        />

                        {selectedProduct && (
                          <div className="whitespace-nowrap text-xs text-gray-600">
                            {fmt(selectedProduct.price)}
                          </div>
                        )}

                        {/* Delete item button */}
                        <button
                          type="button"
                          onClick={() => removeItem(i)}
                          className="shrink-0 text-gray-400 hover:text-red-500"
                        >
                          <FiX size={14} aria-hidden />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </AdminFormDrawer>

      {confirmDialog}
    </AdminPageLayout>
  );
}
