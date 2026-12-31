import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { categoryService, productService } from '../../services/productService';
import { sizeService } from '../../services/sizeService';
import { imageService } from '../../services/imageService';
import { getApiError } from '../../utils/errorHandler';
import { formatPrice } from '../../utils/formatters';
import { slugify } from '../../utils/slugify';
import type { BulkImportResult, CategoryDto, CreateProductRequest, ProductDto, UpdateProductRequest } from '../../types/product';
import type { SizeDto, SizeCategory } from '../../types/size';
import GenerateDescriptionButton from '../../components/GenerateDescriptionButton';
import ImageUploadField from '../../components/common/ImageUploadField';
import ProductImagesManager from '../../components/admin/ProductImagesManager';
import { getImageUrl } from '../../utils/imageUrl';
import {
  AdminDataTable,
  AdminFormDrawer,
  AdminPageLayout,
  AdminRowActions,
  AdminSelect,
  AsyncSelect,
  FormField,
  useAdminConfirm,
  type AdminFilterField,
  type AdminTableColumn,
  type AdminSelectOption,
} from '../../components/admin/ui';

const EMPTY_CREATE: CreateProductRequest = {
  name: '', description: '', price: 0, originalPrice: undefined,
  categoryId: '', slug: '', imageUrl: '', hasSizes: false, sizeType: null,
};

const FIELD_CLS =
  'h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition-colors placeholder:text-gray-400 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30';
const TEXTAREA_CLS =
  'min-h-[96px] w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 outline-none transition-colors placeholder:text-gray-400 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30';

let categoriesPromise: Promise<CategoryDto[]> | null = null;
function loadCategoriesOnce() {
  categoriesPromise ??= categoryService.getCategories().catch((err) => {
    categoriesPromise = null;
    throw err;
  });
  return categoriesPromise;
}

function sameSet(a: Set<string>, b: Set<string>) {
  return a.size === b.size && Array.from(a).every((value) => b.has(value));
}

export default function AdminProductPage() {
  const { t } = useTranslation('admin');
  const { t: tToast } = useTranslation('toast');
  const navigate = useNavigate();
  const { confirm, confirmDialog } = useAdminConfirm();
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [allProducts, setAllProducts] = useState<ProductDto[] | null>(null);
  const [columnFilterActive, setColumnFilterActive] = useState(false);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Bulk actions state
  const [bulkLoading, setBulkLoading] = useState(false);
  // Filter state
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [sortBy, setSortBy] = useState('newest');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState<CreateProductRequest>(EMPTY_CREATE);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [createKey, setCreateKey] = useState(0);

  // Edit modal
  const [editProduct, setEditProduct] = useState<ProductDto | null>(null);
  const [editForm, setEditForm] = useState<UpdateProductRequest>({ name: '', description: '', price: 0, originalPrice: null, imageUrl: null });
  const [editInitialForm, setEditInitialForm] = useState<UpdateProductRequest | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  // Size management (inline in edit modal)
  const [masterSizes, setMasterSizes] = useState<SizeDto[]>([]);
  const [checkedSizeIds, setCheckedSizeIds] = useState<Set<string>>(new Set());
  const [editInitialSizeIds, setEditInitialSizeIds] = useState<Set<string>>(new Set());
  const [sizesLoading, setSizesLoading] = useState(false);

  // CSV import
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<BulkImportResult | null>(null);

  const loadCategoryOptions = useCallback(async (): Promise<AdminSelectOption[]> => {
    const cats = await loadCategoriesOnce();
    setCategories(cats);
    return cats.map((category) => ({ value: category.id, label: category.name }));
  }, []);

  useEffect(() => {
    void loadCategoryOptions().catch(console.error);
  }, [loadCategoryOptions]);

  const loadProducts = async (p: number) => {
    setLoading(true);
    try {
      const isActiveFilter = filterValues.isActiveFilter ? filterValues.isActiveFilter === 'true' : undefined;
      const result = await productService.getAdminProducts({
        page: p,
        pageSize: 15,
        categoryId: filterValues.categoryId || undefined,
        search: filterValues.search || undefined,
        isActiveFilter,
        priceMin: filterValues.priceMin ? Number(filterValues.priceMin) : undefined,
        priceMax: filterValues.priceMax ? Number(filterValues.priceMax) : undefined,
        sortBy: sortBy || undefined,
      });
      setProducts(result.items);
      setTotalPages(result.totalPages);
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts(page);
  }, [page, filterValues, sortBy, sortDirection]);

  useEffect(() => {
    if (!columnFilterActive) {
      setAllProducts(null);
      return;
    }
    let cancelled = false;
    void productService.getAdminProducts({
      page: 1,
      pageSize: 1000,
      categoryId: filterValues.categoryId || undefined,
      search: filterValues.search || undefined,
      isActiveFilter: filterValues.isActiveFilter ? filterValues.isActiveFilter === 'true' : undefined,
      priceMin: filterValues.priceMin ? Number(filterValues.priceMin) : undefined,
      priceMax: filterValues.priceMax ? Number(filterValues.priceMax) : undefined,
      sortBy: sortBy || undefined,
    }).then((result) => {
      if (!cancelled) setAllProducts(result.items);
    }).catch(() => {
      if (!cancelled) setAllProducts(null);
    });
    return () => { cancelled = true; };
  }, [columnFilterActive, filterValues, sortBy]);

  /* ── Create ── */
  const handleCreateNameChange = (name: string) =>
    setCreateForm((f) => ({ ...f, name, slug: slugify(name) }));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      await productService.createProduct({
        ...createForm,
        originalPrice: createForm.originalPrice || undefined,
        imageUrl: createForm.imageUrl || null,
      });
      setShowCreate(false);
      setCreateForm(EMPTY_CREATE);
      setCreateKey((k) => k + 1);
      await loadProducts(1);
      setPage(1);
      toast.success(tToast('productCreated'));
    } catch (err) {
      setCreateError(getApiError(err, tToast('productCreateFailed')));
    } finally {
      setCreating(false);
    }
  };

  /* ── Edit ── */
  const openEdit = (p: ProductDto) => {
    const initial: UpdateProductRequest = {
      name: p.name,
      description: p.description,
      price: p.price,
      originalPrice: p.originalPrice !== p.price ? p.originalPrice : null,
      imageUrl: p.imageUrl || '',
      hasSizes: p.hasSizes,
      sizeType: p.sizeType,
    };
    setEditProduct(p);
    setEditForm(initial);
    setEditInitialForm(initial);
    setMasterSizes([]);
    setCheckedSizeIds(new Set());
    setEditInitialSizeIds(new Set());
    setEditError(null);
    loadEditSizes(p);
  };

  /* ── Size Management (inline in Edit modal) ── */
  const loadEditSizes = async (p: ProductDto) => {
    if (!p.hasSizes) return;
    setSizesLoading(true);
    try {
      const category = p.sizeType as SizeCategory | null;
      const [masters, current] = await Promise.all([
        category ? sizeService.getByCategory(category) : sizeService.getAllAdmin(),
        sizeService.getProductSizes(p.id),
      ]);
      setMasterSizes(masters);
      const checked = new Set(current.filter((ps) => ps.sizeId).map((ps) => ps.sizeId as string));
      setCheckedSizeIds(checked);
      setEditInitialSizeIds(checked);
    } finally {
      setSizesLoading(false);
    }
  };

  const loadSizeMastersForType = async (sizeType: SizeCategory | null) => {
    setSizesLoading(true);
    try {
      const masters = sizeType
        ? await sizeService.getByCategory(sizeType)
        : await sizeService.getAllAdmin();
      setMasterSizes(masters);
    } catch {
      setMasterSizes([]);
    } finally {
      setSizesLoading(false);
    }
  };

  const handleEditSizeTypeChange = (sizeType: string | null) => {
    setEditForm((f) => ({ ...f, sizeType }));
    setCheckedSizeIds(new Set());
    void loadSizeMastersForType(sizeType as SizeCategory | null);
  };

  const toggleSizeCheck = (sizeId: string) => {
    setCheckedSizeIds((prev) => {
      const next = new Set(prev);
      if (next.has(sizeId)) next.delete(sizeId);
      else next.add(sizeId);
      return next;
    });
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProduct) return;
    setEditError(null);
    setEditing(true);
    try {
      await productService.updateProduct(editProduct.id, {
        ...editForm,
        originalPrice: editForm.originalPrice || null,
        imageUrl: editForm.imageUrl || null,
      });
      if (editForm.hasSizes && masterSizes.length > 0) {
        await sizeService.setProductSizes(editProduct.id, Array.from(checkedSizeIds));
      }
      setEditProduct(null);
      await loadProducts(page);
      toast.success(tToast('productUpdated'));
    } catch (err) {
      setEditError(getApiError(err, tToast('productUpdateFailed')));
    } finally {
      setEditing(false);
    }
  };

  /* ── Bulk Actions ── */
  const handleBulkAction = (actionId: string, ids: string[]) => {
    if (ids.length === 0) return;
    confirm({
      title: t('bulkConfirmTitle'),
      message: t('bulkConfirmMessage', { count: ids.length }),
      variant: actionId === 'delete' ? 'danger' : 'warning',
      confirmLabel: t('bulkConfirm'),
      onConfirm: async () => {
        setBulkLoading(true);
        try {
          const result = await productService.bulkUpdateProducts(
            ids,
            actionId as 'activate' | 'deactivate' | 'delete',
          );
          toast.success(t('bulkResultSuccess', { count: result.succeeded }));
          if (result.failed > 0) {
            toast.error(t('bulkResultFailed', { count: result.failed }));
          }
          await loadProducts(page);
        } catch (err) {
          toast.error(getApiError(err, tToast('loadFailed')));
        } finally {
          setBulkLoading(false);
        }
      },
    });
  };

  const bulkActions = [
    { id: 'activate', label: t('bulkActivate'), variant: 'default' as const },
    { id: 'deactivate', label: t('bulkDeactivate'), variant: 'warning' as const },
    { id: 'delete', label: t('bulkDelete'), variant: 'danger' as const },
  ];

  const filterFields: AdminFilterField[] = [
    { key: 'search', type: 'search', label: t('filterSearch'), placeholder: t('filterSearch'), className: 'min-w-[240px] flex-1' },
    { key: 'categoryId', type: 'select', label: t('filterCategory'), placeholder: t('filterAll'), options: categories.map((c) => ({ value: c.id, label: c.name })) },
    { key: 'isActiveFilter', type: 'select', label: t('filterStatus'), placeholder: t('filterAll'), options: [
      { value: 'true', label: t('filterActive') },
      { value: 'false', label: t('filterInactive') },
    ]},
    { key: 'priceMin', type: 'number', label: t('filterPriceMin'), placeholder: '0', className: 'w-[130px]' },
    { key: 'priceMax', type: 'number', label: t('filterPriceMax'), placeholder: '0', className: 'w-[130px]' },
  ];

  /* ── Delete ── */
  const handleDelete = (id: string, name: string) => {
    confirm({
      title: t('bulkConfirmTitle'),
      message: t('confirmDeleteProduct', { name }),
      variant: 'danger',
      confirmLabel: t('delete'),
      onConfirm: async () => {
        try {
          await productService.deleteProduct(id);
          await loadProducts(page);
          toast.success(tToast('productDeleted'));
        } catch {
          toast.error(tToast('productDeleteFailed'));
        }
      },
    });
  };

  /* ── CSV Import ── */
  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportResult(null);
    try {
      const result = await productService.bulkImportProducts(file);
      setImportResult(result);
      if (result.created > 0) {
        toast.success(tToast('productCreated'));
        await loadProducts(1);
        setPage(1);
      }
      if (result.failed > 0) {
        toast.error(tToast('importFailedRows', { count: result.failed }));
      }
    } catch (err) {
      toast.error(getApiError(err, tToast('importFailed')));
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const renderDescriptionField = (
    value: string,
    onChange: (v: string) => void,
    categoryName: string,
    productName: string,
  ) => (
    <FormField label={t('productDescriptionLabel')} required>
      <div className="mb-1 flex justify-end">
        <GenerateDescriptionButton
          productName={productName}
          categoryName={categoryName}
          onGenerated={onChange}
        />
      </div>
      <textarea
        required
        rows={3}
        className={TEXTAREA_CLS}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </FormField>
  );

  const sizeTypeOptions: AdminSelectOption[] = [
    { value: 'DrinkSize', label: t('sizeTypeDrink') },
    { value: 'FoodPortion', label: t('sizeTypeFood') },
    { value: 'MealSize', label: t('sizeTypeMeal') },
    { value: 'Custom', label: t('sizeTypeCustom') },
  ];

  const isEditDirty = Boolean(
    editProduct &&
    editInitialForm &&
    (JSON.stringify(editForm) !== JSON.stringify(editInitialForm) ||
      !sameSet(checkedSizeIds, editInitialSizeIds)),
  );
  const isCreateDirty = JSON.stringify(createForm) !== JSON.stringify(EMPTY_CREATE);

  const columns: AdminTableColumn<ProductDto>[] = [
    {
      key: 'image',
      header: t('colImage'),
      render: (p) => (
        <div className="h-14 w-14 overflow-hidden rounded-xl bg-gray-100">
          {p.imageUrl ? (
            <img src={getImageUrl(p.imageUrl)} alt={p.name} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-lg text-gray-300">🍔</div>
          )}
        </div>
      ),
    },
    {
      key: 'name',
      header: t('colFood'),
      sortable: true,
      sortField: 'name',
      filterType: 'text',
      filterValue: (p) => p.name,
      render: (p) => (
        <>
          <div className="line-clamp-1 font-medium text-gray-800">{p.name}</div>
          <div className="font-mono text-xs text-gray-400">{p.slug}</div>
        </>
      ),
    },
    {
      key: 'price',
      header: t('sellingPrice'),
      sortable: true,
      sortField: 'price',
      filterType: 'number',
      filterValue: (p) => p.price,
      render: (p) => <span className="font-medium text-rose-600">{formatPrice(p.price)}</span>,
    },
    {
      key: 'originalPrice',
      header: t('colListedPrice'),
      headerClassName: 'hidden sm:table-cell',
      className: 'hidden sm:table-cell text-xs text-gray-400',
      filterType: 'number',
      filterValue: (p) => p.originalPrice,
      render: (p) => (p.originalPrice > p.price ? <span className="line-through">{formatPrice(p.originalPrice)}</span> : '—'),
    },
    {
      key: 'status',
      header: t('status'),
      filterType: 'select',
      filterOptions: [
        { value: 'true', label: t('statusServing') },
        { value: 'false', label: t('statusHidden') },
      ],
      filterValue: (p) => String(p.isActive),
      render: (p) => (
        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${p.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
          {p.isActive ? t('statusServing') : t('statusHidden')}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('actions'),
      align: 'right',
      headerClassName: 'text-right',
      className: 'text-right whitespace-nowrap',
      render: (p) => (
        <AdminRowActions
          actions={[
            { label: t('view'), onClick: () => navigate(`/products/${p.slug}`), variant: 'view' },
            { label: t('edit'), onClick: () => openEdit(p), variant: 'edit' },
            { label: t('delete'), onClick: () => handleDelete(p.id, p.name), variant: 'delete' },
          ]}
        />
      ),
    },
  ];

  return (
    <AdminPageLayout
      title={t('manageProducts')}
      actions={
        <>
          <label className={`inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-colors ${
            importing ? 'cursor-not-allowed bg-gray-100 text-gray-400' : 'bg-green-600 text-white hover:bg-green-700'
          }`}>
            {importing ? t('importingBtn') : t('importCsvBtn')}
            <input
              type="file"
              accept=".csv"
              className="hidden"
              disabled={importing}
              onChange={handleImportCsv}
            />
          </label>
          <button
            onClick={() => { setShowCreate(true); setCreateError(null); setCreateForm(EMPTY_CREATE); setCreateKey((k) => k + 1); }}
            className="inline-flex h-10 items-center rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
          >
            + {t('addProduct')}
          </button>
        </>
      }
    >
      {importResult && (
        <div className="mb-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-700">{t('importResultTitle')}</h3>
            <button onClick={() => setImportResult(null)} className="text-lg leading-none text-gray-400 hover:text-gray-600">×</button>
          </div>
          <div className="mb-3 flex gap-4">
            <span className="text-sm font-medium text-green-600">{t('importCreated', { count: importResult.created })}</span>
            {importResult.failed > 0 && (
              <span className="text-sm font-medium text-red-600">{t('importFailedCount', { count: importResult.failed })}</span>
            )}
          </div>
          {importResult.errors.length > 0 && (
            <div className="max-h-48 overflow-y-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-500">
                    <th className="w-12 pb-1 text-left">{t('importRowCol')}</th>
                    <th className="w-24 pb-1 text-left">{t('importFieldCol')}</th>
                    <th className="pb-1 text-left">{t('importErrorCol')}</th>
                  </tr>
                </thead>
                <tbody>
                  {importResult.errors.map((err, i) => (
                    <tr key={i} className="border-b border-gray-50">
                      <td className="py-1 text-gray-400">{err.row}</td>
                      <td className="py-1 text-gray-600">{err.field}</td>
                      <td className="py-1 text-red-600">{err.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <AdminDataTable
        columns={columns}
        data={products}
        allData={allProducts ?? undefined}
        onColumnFilterActiveChange={setColumnFilterActive}
        getRowId={(product) => product.id}
        isLoading={loading}
        filters={{
          fields: filterFields,
          values: filterValues,
          onChange: (key, value) => {
            setFilterValues((prev) => ({ ...prev, [key]: value }));
            setPage(1);
          },
          onReset: () => {
            setFilterValues({});
            setPage(1);
          },
          isLoading: loading,
        }}
        sorting={{
          sortBy,
          sortDirection,
          onSort: (field, direction) => {
            setSortBy(field);
            setSortDirection(direction);
            setPage(1);
          },
        }}
        bulkActions={{
          actions: bulkActions,
          onAction: handleBulkAction,
          isLoading: bulkLoading,
        }}
        pagination={{
          page,
          totalPages,
          onPageChange: setPage,
          disabled: loading,
        }}
        emptyState={{
          title: t('noData', { ns: 'common' }),
          description: t('emptyTableHint'),
          actionLabel: t('addProduct'),
          onAction: () => { setShowCreate(true); setCreateError(null); setCreateForm(EMPTY_CREATE); setCreateKey((k) => k + 1); },
        }}
      />

      {/* Create Drawer */}
      <AdminFormDrawer
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onSubmit={handleCreate}
        title={t('createProduct')}
        saving={creating}
        submitLabel={t('save', { ns: 'common' })}
        error={createError}
        isDirty={isCreateDirty}
      >
        <FormField label={t('productName')} required>
          <input
            required
            className={FIELD_CLS}
            value={createForm.name}
            onChange={(e) => handleCreateNameChange(e.target.value)}
          />
        </FormField>
        <FormField label={t('slugLabel')} required>
          <input
            required
            className={`${FIELD_CLS} bg-gray-50`}
            value={createForm.slug}
            onChange={(e) => setCreateForm((f) => ({ ...f, slug: e.target.value }))}
          />
        </FormField>
        {renderDescriptionField(
          createForm.description,
          (v) => setCreateForm((f) => ({ ...f, description: v })),
          categories.find((c) => c.id === createForm.categoryId)?.name ?? '',
          createForm.name,
        )}
        <div className="grid grid-cols-2 gap-3">
          <FormField label={`${t('sellingPrice')} (${t('currencyVnd')})`} required>
            <input
              required
              type="number"
              min={1}
              className={FIELD_CLS}
              value={createForm.price || ''}
              onChange={(e) => setCreateForm((f) => ({ ...f, price: Number(e.target.value) }))}
            />
          </FormField>
          <FormField label={`${t('originalPrice', { ns: 'product' })} (${t('currencyVnd')})`}>
            <input
              type="number"
              min={0}
              placeholder={t('originalPricePlaceholderCreate')}
              className={FIELD_CLS}
              value={createForm.originalPrice || ''}
              onChange={(e) => setCreateForm((f) => ({ ...f, originalPrice: Number(e.target.value) || undefined }))}
            />
          </FormField>
        </div>
        <FormField label={t('categoryGroup')} required>
          <AsyncSelect
            loadOptions={loadCategoryOptions}
            value={createForm.categoryId || null}
            onChange={(value) => setCreateForm((f) => ({ ...f, categoryId: value ?? '' }))}
            placeholder={t('selectCategory')}
            clearable={false}
          />
        </FormField>
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="create-has-sizes"
            className="h-4 w-4 rounded border-gray-300"
            checked={createForm.hasSizes || false}
            onChange={(e) => setCreateForm((f) => ({ ...f, hasSizes: e.target.checked, sizeType: e.target.checked ? f.sizeType : null }))}
          />
          <label htmlFor="create-has-sizes" className="text-sm font-medium text-gray-700">{t('hasSizes')}</label>
        </div>
        {createForm.hasSizes && (
          <FormField label={t('sizeTypeLabel')}>
            <AdminSelect
              options={sizeTypeOptions}
              value={createForm.sizeType || null}
              onChange={(value) => setCreateForm((f) => ({ ...f, sizeType: value }))}
              placeholder={t('selectSizeType')}
              clearable={false}
            />
          </FormField>
        )}
        <ImageUploadField
          key={createKey}
          currentUrl={createForm.imageUrl}
          onUploaded={(url) => setCreateForm((f) => ({ ...f, imageUrl: url }))}
          uploadFn={imageService.uploadProductImage}
        />
      </AdminFormDrawer>

      {/* Edit Drawer */}
      <AdminFormDrawer
        open={Boolean(editProduct)}
        onClose={() => setEditProduct(null)}
        onSubmit={handleEdit}
        title={t('edit', { ns: 'common' })}
        subtitle={editProduct?.slug}
        saving={editing}
        submitLabel={t('saveChanges')}
        error={editError}
        isDirty={isEditDirty}
      >
        <FormField label={t('productName')} required>
          <input
            required
            className={FIELD_CLS}
            value={editForm.name}
            onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
          />
        </FormField>
        {renderDescriptionField(
          editForm.description,
          (v) => setEditForm((f) => ({ ...f, description: v })),
          categories.find((c) => c.id === editProduct?.categoryId)?.name ?? '',
          editForm.name,
        )}
        <div className="grid grid-cols-2 gap-3">
          <FormField label={`${t('sellingPrice')} (${t('currencyVnd')})`} required>
            <input
              required
              type="number"
              min={1}
              className={FIELD_CLS}
              value={editForm.price || ''}
              onChange={(e) => setEditForm((f) => ({ ...f, price: Number(e.target.value) }))}
            />
          </FormField>
          <FormField label={`${t('originalPrice', { ns: 'product' })} (${t('currencyVnd')})`}>
            <input
              type="number"
              min={0}
              placeholder={t('originalPricePlaceholderEdit')}
              className={FIELD_CLS}
              value={editForm.originalPrice ?? ''}
              onChange={(e) => setEditForm((f) => ({ ...f, originalPrice: Number(e.target.value) || null }))}
            />
          </FormField>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="edit-has-sizes"
            className="h-4 w-4 rounded border-gray-300"
            checked={editForm.hasSizes || false}
            onChange={(e) => {
              const checked = e.target.checked;
              setEditForm((f) => ({
                ...f,
                hasSizes: checked,
                sizeType: checked ? f.sizeType : null,
              }));
              if (checked) {
                void loadSizeMastersForType((editForm.sizeType as SizeCategory | null) ?? null);
              } else {
                setMasterSizes([]);
                setCheckedSizeIds(new Set());
              }
            }}
          />
          <label htmlFor="edit-has-sizes" className="text-sm font-medium text-gray-700">{t('hasSizes')}</label>
        </div>
        {editForm.hasSizes && (
          <>
            <FormField label={t('sizeTypeLabel')}>
              <AdminSelect
                options={sizeTypeOptions}
                value={editForm.sizeType || null}
                onChange={handleEditSizeTypeChange}
                placeholder={t('selectSizeType')}
                clearable={false}
              />
            </FormField>
            <FormField label={t('appliedSizes')}>
              {sizesLoading ? (
                <p className="py-2 text-xs text-gray-400">{t('loadingSizes')}</p>
              ) : masterSizes.length === 0 ? (
                <p className="py-2 text-xs text-gray-400">
                  {t('noSizes')}{' '}
                  <a href="/admin/sizes" className="text-rose-600 hover:underline">{t('manageSizesLink')}</a>
                </p>
              ) : (
                <ul className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-gray-200 p-2">
                  {masterSizes.map((s) => (
                    <li
                      key={s.id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-gray-50"
                      onClick={() => toggleSizeCheck(s.id)}
                    >
                      <input
                        type="checkbox"
                        readOnly
                        checked={checkedSizeIds.has(s.id)}
                        className="h-4 w-4 cursor-pointer rounded border-gray-300 text-rose-600"
                      />
                      <span className="flex-1 text-sm">{s.label}</span>
                      <span className="text-xs text-gray-400">#{s.displayOrder}</span>
                    </li>
                  ))}
                </ul>
              )}
            </FormField>
          </>
        )}
        <ImageUploadField
          key={editProduct?.id}
          currentUrl={editForm.imageUrl}
          onUploaded={(url) => setEditForm((f) => ({ ...f, imageUrl: url }))}
          uploadFn={imageService.uploadProductImage}
        />
        {editProduct && <ProductImagesManager productId={editProduct.id} />}
      </AdminFormDrawer>
      {confirmDialog}
    </AdminPageLayout>
  );
}
