import { useEffect, useState } from 'react';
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
import AdminLayout from '../../components/AdminLayout';
import ImageUploadField from '../../components/common/ImageUploadField';
import Pagination from '../../components/common/Pagination';
import ProductImagesManager from '../../components/admin/ProductImagesManager';
import { getImageUrl } from '../../utils/imageUrl';
import { BulkActionToolbar, AdminFilterPanel, SortableColumnHeader, AdminTableCheckbox } from '../../components/admin';
import { PageLoading } from '../../components/ui';

const EMPTY_CREATE: CreateProductRequest = {
  name: '', description: '', price: 0, originalPrice: undefined,
  categoryId: '', slug: '', imageUrl: '', hasSizes: false, sizeType: null,
};

const INPUT_CLS = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-rose-400 focus:outline-none';

export default function AdminProductPage() {
  const { t } = useTranslation('admin');
  const { t: tToast } = useTranslation('toast');
  const navigate = useNavigate();
  const [products,    setProducts]    = useState<ProductDto[]>([]);
  const [categories,  setCategories]  = useState<CategoryDto[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [page,        setPage]        = useState(1);
  const [totalPages,  setTotalPages]  = useState(1);

  // Bulk actions state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkLoading, setBulkLoading] = useState(false);
  // Filter state
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [sortBy, setSortBy] = useState('newest');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Create modal
  const [showCreate,  setShowCreate]  = useState(false);
  const [createForm,  setCreateForm]  = useState<CreateProductRequest>(EMPTY_CREATE);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating,    setCreating]    = useState(false);
  const [createKey,   setCreateKey]   = useState(0);

  // Edit modal
  const [editProduct, setEditProduct] = useState<ProductDto | null>(null);
  const [editForm,    setEditForm]    = useState<UpdateProductRequest>({ name: '', description: '', price: 0, originalPrice: null, imageUrl: null });
  const [editError,   setEditError]   = useState<string | null>(null);
  const [editing,     setEditing]     = useState(false);

  // Size management (inline in edit modal)
  const [masterSizes,    setMasterSizes]    = useState<SizeDto[]>([]);
  const [checkedSizeIds, setCheckedSizeIds] = useState<Set<string>>(new Set());
  const [sizesLoading,   setSizesLoading]   = useState(false);

  // CSV import
  const [importing,     setImporting]     = useState(false);
  const [importResult,  setImportResult]  = useState<BulkImportResult | null>(null);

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
    categoryService.getCategories().then(setCategories).catch(console.error);
  }, []);

  useEffect(() => {
    loadProducts(page);
  }, [page, filterValues, sortBy, sortDirection]);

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
    setEditProduct(p);
    setEditForm({
      name: p.name,
      description: p.description,
      price: p.price,
      originalPrice: p.originalPrice !== p.price ? p.originalPrice : null,
      imageUrl: p.imageUrl || '',
      hasSizes: p.hasSizes,
      sizeType: p.sizeType,
    });
    setMasterSizes([]);
    setCheckedSizeIds(new Set());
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
    } finally {
      setSizesLoading(false);
    }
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
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(new Set(products.map((p) => p.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleSelectOne = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const handleBulkAction = async (actionId: string) => {
    const ids = Array.from(selectedIds);
    if (!confirm(t('bulkConfirmMessage', { count: ids.length }))) return;

    setBulkLoading(true);
    try {
      const result = await productService.bulkUpdateProducts(ids, actionId as any);
      toast.success(t('bulkResultSuccess', { count: result.succeeded }));
      if (result.failed > 0) {
        toast.error(t('bulkResultFailed', { count: result.failed }));
      }
      setSelectedIds(new Set());
      await loadProducts(page);
    } catch (err) {
      toast.error(getApiError(err, tToast('loadFailed')));
    } finally {
      setBulkLoading(false);
    }
  };

  const bulkActions = [
    { id: 'activate', label: t('bulkActivate'), variant: 'default' as const },
    { id: 'deactivate', label: t('bulkDeactivate'), variant: 'warning' as const },
    { id: 'delete', label: t('bulkDelete'), variant: 'danger' as const },
  ];

  const filterFields = [
    { key: 'search', type: 'text' as const, label: t('filterSearch'), placeholder: t('filterSearch') },
    { key: 'categoryId', type: 'select' as const, label: t('filterCategory'), options: categories.map((c) => ({ value: c.id, label: c.name })) },
    { key: 'isActiveFilter', type: 'select' as const, label: t('filterStatus'), options: [
      { value: 'true', label: t('filterActive') },
      { value: 'false', label: t('filterInactive') },
    ]},
    { key: 'priceMin', type: 'number' as const, label: t('filterPriceMin') },
    { key: 'priceMax', type: 'number' as const, label: t('filterPriceMax') },
  ];

  /* ── Delete ── */
  const handleDelete = async (id: string, name: string) => {
    if (!confirm(t('confirmDeleteProduct', { name }))) return;
    try {
      await productService.deleteProduct(id);
      await loadProducts(page);
      toast.success(tToast('productDeleted'));
    } catch {
      toast.error(tToast('productDeleteFailed'));
    }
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

  /* ── Shared description field ── */
  const DescField = ({ value, onChange, categoryName, productName }: {
    value: string; onChange: (v: string) => void;
    categoryName: string; productName: string;
  }) => (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="block text-sm font-medium text-gray-700">{t('productDescriptionLabel')}</label>
        <GenerateDescriptionButton
          productName={productName}
          categoryName={categoryName}
          onGenerated={onChange}
        />
      </div>
      <textarea required rows={3} className={INPUT_CLS}
        value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );

  return (
    <AdminLayout title={t('manageProducts')}>
      <div className="flex justify-end gap-2 mb-4">
        <label className={`flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg cursor-pointer transition-colors ${
          importing ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : 'bg-green-600 text-white hover:bg-green-700'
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
          className="bg-rose-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-rose-700"
        >
          + {t('addProduct')}
        </button>
      </div>

      {/* Filter Panel */}
      <div className="mb-4">
        <AdminFilterPanel
          fields={filterFields}
          values={filterValues}
          onChange={(key, value) => {
            setFilterValues((prev) => ({ ...prev, [key]: value }));
            setPage(1);
          }}
          onApply={() => loadProducts(1)}
          onReset={() => {
            setFilterValues({});
            setPage(1);
          }}
          isLoading={loading}
        />
      </div>

      {/* Import Result Panel */}
      {importResult && (
        <div className="mb-4 p-4 bg-white rounded-xl border border-gray-200 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-700">{t('importResultTitle')}</h3>
            <button onClick={() => setImportResult(null)} className="text-gray-400 hover:text-gray-600 text-lg leading-none">×</button>
          </div>
          <div className="flex gap-4 mb-3">
            <span className="text-sm text-green-600 font-medium">{t('importCreated', { count: importResult.created })}</span>
            {importResult.failed > 0 && (
              <span className="text-sm text-red-600 font-medium">{t('importFailedCount', { count: importResult.failed })}</span>
            )}
          </div>
          {importResult.errors.length > 0 && (
            <div className="max-h-48 overflow-y-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-500 border-b border-gray-100">
                    <th className="text-left pb-1 w-12">{t('importRowCol')}</th>
                    <th className="text-left pb-1 w-24">{t('importFieldCol')}</th>
                    <th className="text-left pb-1">{t('importErrorCol')}</th>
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

      {/* Create Modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 my-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-semibold mb-4">{t('createProduct')}</h2>
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('productName')}</label>
                <input required className={INPUT_CLS} value={createForm.name}
                  onChange={(e) => handleCreateNameChange(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Slug</label>
                <input required className={`${INPUT_CLS} bg-gray-50`} value={createForm.slug}
                  onChange={(e) => setCreateForm((f) => ({ ...f, slug: e.target.value }))} />
              </div>
              <DescField
                value={createForm.description}
                onChange={(v) => setCreateForm((f) => ({ ...f, description: v }))}
                productName={createForm.name}
                categoryName={categories.find((c) => c.id === createForm.categoryId)?.name ?? ''}
              />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('sellingPrice')} (VND)</label>
                  <input required type="number" min={1} className={INPUT_CLS}
                    value={createForm.price || ''}
                    onChange={(e) => setCreateForm((f) => ({ ...f, price: Number(e.target.value) }))} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('originalPrice', { ns: 'product' })} (VND)</label>
                  <input type="number" min={0} placeholder={t('originalPricePlaceholderCreate')} className={INPUT_CLS}
                    value={createForm.originalPrice || ''}
                    onChange={(e) => setCreateForm((f) => ({ ...f, originalPrice: Number(e.target.value) || undefined }))} />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('categoryGroup')}</label>
                <select required className={INPUT_CLS} value={createForm.categoryId}
                  onChange={(e) => setCreateForm((f) => ({ ...f, categoryId: e.target.value }))}>
                  <option value="">{t('selectCategory')}</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <input type="checkbox" id="create-has-sizes" className="w-4 h-4 rounded border-gray-300"
                  checked={createForm.hasSizes || false}
                  onChange={(e) => setCreateForm((f) => ({ ...f, hasSizes: e.target.checked, sizeType: e.target.checked ? f.sizeType : null }))} />
                <label htmlFor="create-has-sizes" className="text-sm font-medium text-gray-700">{t('hasSizes')}</label>
              </div>
              {createForm.hasSizes && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('sizeTypeLabel')}</label>
                  <select className={INPUT_CLS} value={createForm.sizeType || ''}
                    onChange={(e) => setCreateForm((f) => ({ ...f, sizeType: e.target.value || null }))}>
                    <option value="">{t('selectSizeType')}</option>
                    <option value="DrinkSize">{t('sizeTypeDrink')}</option>
                    <option value="FoodPortion">{t('sizeTypeFood')}</option>
                    <option value="MealSize">{t('sizeTypeMeal')}</option>
                    <option value="Custom">{t('sizeTypeCustom')}</option>
                  </select>
                </div>
              )}
              <ImageUploadField
                key={createKey}
                currentUrl={createForm.imageUrl}
                onUploaded={(url) => setCreateForm((f) => ({ ...f, imageUrl: url }))}
                uploadFn={imageService.uploadProductImage}
              />
              {createError && <p className="text-sm text-red-500">{createError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)}
                  className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">{t('cancel', { ns: 'common' })}</button>
                <button type="submit" disabled={creating}
                  className="px-4 py-2 text-sm bg-rose-600 text-white rounded-lg hover:bg-rose-700 disabled:opacity-60">
                  {creating ? t('creating') : t('save', { ns: 'common' })}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editProduct && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 my-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-semibold mb-1">{t('edit', { ns: 'common' })}</h2>
            <p className="text-xs text-gray-400 mb-4 font-mono">{editProduct.slug}</p>
            <form onSubmit={handleEdit} className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('productName')}</label>
                <input required className={INPUT_CLS} value={editForm.name}
                  onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))} />
              </div>
              <DescField
                value={editForm.description}
                onChange={(v) => setEditForm((f) => ({ ...f, description: v }))}
                productName={editForm.name}
                categoryName={categories.find((c) => c.id === editProduct.categoryId)?.name ?? ''}
              />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('sellingPrice')} (VND)</label>
                  <input required type="number" min={1} className={INPUT_CLS}
                    value={editForm.price || ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, price: Number(e.target.value) }))} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('originalPrice', { ns: 'product' })} (VND)</label>
                  <input type="number" min={0} placeholder={t('originalPricePlaceholderEdit')} className={INPUT_CLS}
                    value={editForm.originalPrice ?? ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, originalPrice: Number(e.target.value) || null }))} />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input type="checkbox" id="edit-has-sizes" className="w-4 h-4 rounded border-gray-300"
                  checked={editForm.hasSizes || false}
                  onChange={(e) => setEditForm((f) => ({ ...f, hasSizes: e.target.checked, sizeType: e.target.checked ? f.sizeType : null }))} />
                <label htmlFor="edit-has-sizes" className="text-sm font-medium text-gray-700">{t('hasSizes')}</label>
              </div>
              {editForm.hasSizes && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">{t('sizeTypeLabel')}</label>
                    <select className={INPUT_CLS} value={editForm.sizeType || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, sizeType: e.target.value || null }))}>
                      <option value="">{t('selectSizeType')}</option>
                      <option value="DrinkSize">{t('sizeTypeDrink')}</option>
                      <option value="FoodPortion">{t('sizeTypeFood')}</option>
                      <option value="MealSize">{t('sizeTypeMeal')}</option>
                      <option value="Custom">{t('sizeTypeCustom')}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">{t('appliedSizes')}</label>
                    {sizesLoading ? (
                      <p className="text-xs text-gray-400 py-2">{t('loadingSizes')}</p>
                    ) : masterSizes.length === 0 ? (
                      <p className="text-xs text-gray-400 py-2">
                        {t('noSizes')}{' '}
                        <a href="/admin/sizes" className="text-rose-600 hover:underline">{t('manageSizesLink')}</a>
                      </p>
                    ) : (
                      <ul className="space-y-1.5 max-h-48 overflow-y-auto border border-gray-200 rounded-lg p-2">
                        {masterSizes.map((s) => (
                          <li key={s.id}
                            className="flex items-center gap-2.5 px-2 py-1.5 rounded-md hover:bg-gray-50 cursor-pointer"
                            onClick={() => toggleSizeCheck(s.id)}
                          >
                            <input
                              type="checkbox"
                              readOnly
                              checked={checkedSizeIds.has(s.id)}
                              className="w-4 h-4 rounded border-gray-300 text-rose-600 cursor-pointer"
                            />
                            <span className="text-sm flex-1">{s.label}</span>
                            <span className="text-xs text-gray-400">#{s.displayOrder}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
              <ImageUploadField
                key={editProduct?.id}
                currentUrl={editForm.imageUrl}
                onUploaded={(url) => setEditForm((f) => ({ ...f, imageUrl: url }))}
                uploadFn={imageService.uploadProductImage}
              />
              {editError && <p className="text-sm text-red-500">{editError}</p>}

              {/* Product Images Manager */}
              {editProduct && <ProductImagesManager productId={editProduct.id} />}

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditProduct(null)}
                  className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">{t('cancel', { ns: 'common' })}</button>
                <button type="submit" disabled={editing}
                  className="px-4 py-2 text-sm bg-rose-600 text-white rounded-lg hover:bg-rose-700 disabled:opacity-60">
                  {editing ? t('saving') : t('saveChanges')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Products Table */}
      {loading ? (
        <PageLoading label={t('loading', { ns: 'common' })} />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="text-left px-4 py-3 font-medium text-gray-600 w-12">
                    <AdminTableCheckbox
                      checked={selectedIds.size > 0 && selectedIds.size === products.length}
                      indeterminate={selectedIds.size > 0 && selectedIds.size < products.length}
                      onChange={(checked) => handleSelectAll(checked)}
                    />
                  </th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">{t('colImage')}</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">
                    <SortableColumnHeader label={t('colFood')} field="name" currentSortBy={sortBy} currentSortDirection={sortDirection}
                      onSort={(field, dir) => {
                        setSortBy(field);
                        setSortDirection(dir);
                        setPage(1);
                      }} />
                  </th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">
                    <SortableColumnHeader label={t('sellingPrice')} field="price" currentSortBy={sortBy} currentSortDirection={sortDirection}
                      onSort={(field, dir) => {
                        setSortBy(field);
                        setSortDirection(dir);
                        setPage(1);
                      }} />
                  </th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600 hidden sm:table-cell">{t('colListedPrice')}</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">{t('status')}</th>
                  <th className="text-right px-4 py-3 font-medium text-gray-600">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <AdminTableCheckbox
                        checked={selectedIds.has(p.id)}
                        onChange={(checked) => handleSelectOne(p.id, checked)}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="h-14 w-14 overflow-hidden rounded-xl bg-gray-100">
                        {p.imageUrl ? (
                          <img src={getImageUrl(p.imageUrl)} alt={p.name} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-lg text-gray-300">🍔</div>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-gray-800 line-clamp-1">{p.name}</div>
                      <div className="text-xs text-gray-400 font-mono">{p.slug}</div>
                    </td>
                    <td className="px-4 py-3 text-rose-600 font-medium">{formatPrice(p.price)}</td>
                    <td className="px-4 py-3 text-gray-400 text-xs hidden sm:table-cell">
                      {p.originalPrice > p.price ? (
                        <span className="line-through">{formatPrice(p.originalPrice)}</span>
                      ) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${p.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                        {p.isActive ? t('statusServing') : t('statusHidden')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-3">
                      <button onClick={() => navigate(`/products/${p.slug}`)}
                        className="text-rose-600 hover:underline text-xs">{t('view')}</button>
                      <button onClick={() => openEdit(p)}
                        className="text-yellow-600 hover:underline text-xs">{t('edit')}</button>
                      <button onClick={() => handleDelete(p.id, p.name)}
                        className="text-red-500 hover:underline text-xs">{t('btnRemove')}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />

          {/* Bulk Action Toolbar */}
          {selectedIds.size > 0 && (
            <BulkActionToolbar
              selectedCount={selectedIds.size}
              actions={bulkActions}
              onAction={handleBulkAction}
              isLoading={bulkLoading}
            />
          )}
        </>
      )}

    </AdminLayout>
  );
}
