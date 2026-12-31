import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { couponService } from '../../services/couponService';
import type { CouponDto, CreateCouponRequest } from '../../services/couponService';
import { formatPrice, formatDateTime } from '../../utils/formatters';
import { getApiError } from '../../utils/errorHandler';
import {
  AdminDataTable,
  AdminFormDrawer,
  AdminPageLayout,
  AdminRowActions,
  AdminSelect,
  FormField,
  useAdminConfirm,
  type AdminFilterField,
  type AdminSelectOption,
  type AdminTableColumn,
} from '../../components/admin/ui';

const FIELD_CLS =
  'h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition-colors placeholder:text-gray-400 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30';

const EMPTY_FORM: CreateCouponRequest = {
  code: '',
  discountType: 1,
  discountValue: 0,
  minOrderValue: 0,
  maxUsage: 1,
  expiresAt: '',
  description: '',
};

// ISO date string → "YYYY-MM-DDThh:mm" for datetime-local input
function toInputValue(iso: string) {
  if (!iso) return '';
  return iso.slice(0, 16);
}

// Earliest expiry for the datetime-local input (today)
function minExpiry() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export default function AdminCouponsPage() {
  const { t } = useTranslation('admin');
  const { t: tToast } = useTranslation('toast');
  const { confirm, confirmDialog } = useAdminConfirm();
  const [coupons, setCoupons] = useState<CouponDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<CreateCouponRequest>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Bulk actions state
  const [bulkLoading, setBulkLoading] = useState(false);
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [allCoupons, setAllCoupons] = useState<CouponDto[] | null>(null);
  const [columnFilterActive, setColumnFilterActive] = useState(false);

  const load = async (p: number = 1) => {
    setLoading(true);
    try {
      const result = await couponService.getAll({
        page: p,
        pageSize: 20,
        search: filterValues.search || undefined,
        isExpired: filterValues.isExpired ? filterValues.isExpired === 'true' : undefined,
      });
      setCoupons(result.items);
      setTotalPages(result.totalPages);
    } catch {
      toast.error(t('error', { ns: 'common' }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(page); }, [page, filterValues]);

  useEffect(() => {
    if (!columnFilterActive) { setAllCoupons(null); return; }
    let cancelled = false;
    void couponService.getAll({
      page: 1,
      pageSize: 1000,
      search: filterValues.search || undefined,
      isExpired: filterValues.isExpired ? filterValues.isExpired === 'true' : undefined,
    }).then((result) => {
      if (!cancelled) setAllCoupons(result.items);
    }).catch(() => {
      if (!cancelled) setAllCoupons(null);
    });
    return () => { cancelled = true; };
  }, [columnFilterActive, filterValues]);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFormError(null);
    setShowCreate(true);
  };

  const handleBulkAction = (_actionId: string, ids: string[]) => {
    if (ids.length === 0) return;
    confirm({
      title: t('bulkConfirmTitle'),
      message: t('bulkConfirmMessage', { count: ids.length }),
      variant: 'danger',
      confirmLabel: t('bulkConfirm'),
      onConfirm: async () => {
        setBulkLoading(true);
        try {
          const result = await couponService.bulkDelete(ids);
          toast.success(t('bulkResultSuccess', { count: result.succeeded }));
          if (result.failed > 0) {
            toast.error(t('bulkResultFailed', { count: result.failed }));
          }
          await load(page);
        } catch (err) {
          toast.error(getApiError(err, tToast('loadFailed')));
        } finally {
          setBulkLoading(false);
        }
      },
    });
  };

  const bulkActions = [
    { id: 'delete', label: t('bulkDelete'), variant: 'danger' as const },
  ];

  const filterFields: AdminFilterField[] = [
    { key: 'search', type: 'search', label: t('filterSearch'), placeholder: t('filterSearch'), className: 'min-w-[240px] flex-1' },
    { key: 'isExpired', type: 'select', label: t('filterStatus'), placeholder: t('filterAll'), options: [
      { value: 'false', label: t('filterNotExpired') },
      { value: 'true', label: t('filterExpired') },
    ]},
  ];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await couponService.create({
        ...form,
        description: form.description?.trim() || undefined,
        expiresAt: new Date(form.expiresAt).toISOString(),
      });
      setShowCreate(false);
      toast.success(tToast('couponCreated'));
      setPage(1);
      await load(1);
    } catch (err) {
      setFormError(getApiError(err, t('adminCouponErrorCreateFailed')));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (code: string) => {
    confirm({
      title: t('bulkConfirmTitle'),
      message: t('confirmDeleteCoupon', { code }),
      variant: 'danger',
      confirmLabel: t('delete'),
      onConfirm: async () => {
        try {
          await couponService.remove(code);
          toast.success(tToast('couponDeleted'));
          await load(page);
        } catch {
          toast.error(t('error', { ns: 'common' }));
        }
      },
    });
  };

  const isExpired = (expiresAt: string) => new Date(expiresAt) < new Date();

  const discountTypeOptions: AdminSelectOption[] = [
    { value: '1', label: t('discountTypePercent') },
    { value: '2', label: t('discountTypeFixed') },
  ];

  const couponStatus = (c: CouponDto): 'active' | 'expired' | 'exhausted' => {
    const expired = isExpired(c.expiresAt);
    const exhausted = c.usedQuantity >= c.maxUsage;
    if (expired) return 'expired';
    if (exhausted) return 'exhausted';
    return 'active';
  };

  const statusFilterOptions: AdminSelectOption[] = [
    { value: 'active', label: t('active') },
    { value: 'expired', label: t('expired') },
    { value: 'exhausted', label: t('exhausted') },
  ];

  const isCouponDirty = JSON.stringify(form) !== JSON.stringify(EMPTY_FORM);

  const columns: AdminTableColumn<CouponDto>[] = [
    {
      key: 'code',
      header: t('code'),
      filterType: 'text',
      filterValue: (c) => c.code,
      render: (c) => (
        <>
          <span className="font-mono font-semibold text-gray-800">{c.code}</span>
          {c.description && (
            <p className="mt-0.5 line-clamp-1 text-xs text-gray-400">{c.description}</p>
          )}
        </>
      ),
    },
    {
      key: 'type',
      header: t('type'),
      filterType: 'select',
      filterOptions: discountTypeOptions,
      filterValue: (c) => String(c.discountType),
      render: (c) => <span className="text-gray-600">{c.discountType === 1 ? t('percent') : t('fixed')}</span>,
    },
    {
      key: 'value',
      header: t('value'),
      filterType: 'number',
      filterValue: (c) => c.discountValue,
      render: (c) => (
        <span className="font-medium text-rose-600">
          {c.discountType === 1 ? `${c.discountValue}%` : formatPrice(c.discountValue)}
        </span>
      ),
    },
    {
      key: 'minOrder',
      header: t('minOrder'),
      headerClassName: 'hidden md:table-cell',
      className: 'hidden md:table-cell text-gray-600',
      filterType: 'number',
      filterValue: (c) => c.minOrderValue,
      render: (c) => (c.minOrderValue > 0 ? formatPrice(c.minOrderValue) : '—'),
    },
    {
      key: 'used',
      header: t('used'),
      filterType: 'text',
      filterValue: (c) => `${c.usedQuantity}/${c.maxUsage}`,
      render: (c) => <span className="text-gray-600">{c.usedQuantity}/{c.maxUsage}</span>,
    },
    {
      key: 'expiry',
      header: t('expiry'),
      headerClassName: 'hidden lg:table-cell',
      className: 'hidden lg:table-cell text-xs text-gray-500',
      filterType: 'text',
      filterValue: (c) => formatDateTime(c.expiresAt),
      render: (c) => formatDateTime(c.expiresAt),
    },
    {
      key: 'status',
      header: t('status'),
      filterType: 'select',
      filterOptions: statusFilterOptions,
      filterValue: (c) => couponStatus(c),
      render: (c) => {
        const status = couponStatus(c);
        return (
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
              status === 'active'
                ? 'bg-green-100 text-green-700'
                : status === 'expired'
                ? 'bg-gray-100 text-gray-500'
                : 'bg-orange-100 text-orange-600'
            }`}
          >
            {status === 'active' ? t('active') : status === 'expired' ? t('expired') : t('exhausted')}
          </span>
        );
      },
    },
    {
      key: 'actions',
      header: t('actions'),
      align: 'right',
      headerClassName: 'text-right',
      className: 'text-right whitespace-nowrap',
      render: (c) => (
        <AdminRowActions
          actions={[
            { label: t('delete'), onClick: () => handleDelete(c.code), variant: 'delete' },
          ]}
        />
      ),
    },
  ];

  return (
    <AdminPageLayout
      title={t('manageCoupons')}
      actions={
        <button
          onClick={openCreate}
          className="inline-flex h-10 items-center rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
        >
          + {t('createCoupon')}
        </button>
      }
    >
      <AdminDataTable
        columns={columns}
        data={coupons}
        allData={allCoupons ?? undefined}
        onColumnFilterActiveChange={setColumnFilterActive}
        getRowId={(coupon) => coupon.id}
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
          actionLabel: t('createCoupon'),
          onAction: openCreate,
        }}
      />

      <AdminFormDrawer
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onSubmit={handleCreate}
        title={t('createCoupon')}
        saving={saving}
        submitLabel={t('createCoupon')}
        error={formError}
        isDirty={isCouponDirty}
      >
        <FormField label={t('couponCode')} required>
          <input
            required
            className={FIELD_CLS}
            placeholder={t('couponCodePlaceholder')}
            value={form.code}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
          />
        </FormField>

        <FormField label={t('discountType')} required>
          <AdminSelect
            options={discountTypeOptions}
            value={String(form.discountType)}
            onChange={(value) => setForm((f) => ({ ...f, discountType: Number(value) as 1 | 2 }))}
            placeholder={t('selectPlaceholder')}
            clearable={false}
          />
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField
            label={`${t('discountValue')} ${form.discountType === 1 ? '(%)' : `(${t('currencyVnd')})`}`}
            required
          >
            <input
              required
              type="number"
              min={1}
              max={form.discountType === 1 ? 100 : undefined}
              className={FIELD_CLS}
              value={form.discountValue || ''}
              onChange={(e) => setForm((f) => ({ ...f, discountValue: Number(e.target.value) }))}
            />
          </FormField>
          <FormField label={t('minOrderValue')} required>
            <input
              required
              type="number"
              min={0}
              className={FIELD_CLS}
              value={form.minOrderValue || ''}
              onChange={(e) => setForm((f) => ({ ...f, minOrderValue: Number(e.target.value) }))}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <FormField label={t('maxUsage')} required>
            <input
              required
              type="number"
              min={1}
              className={FIELD_CLS}
              value={form.maxUsage || ''}
              onChange={(e) => setForm((f) => ({ ...f, maxUsage: Number(e.target.value) }))}
            />
          </FormField>
          <FormField label={t('expiryDate')} required>
            <input
              required
              type="datetime-local"
              min={minExpiry()}
              className={FIELD_CLS}
              value={toInputValue(form.expiresAt)}
              onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
            />
          </FormField>
        </div>

        <FormField label={
          <span>
            {t('descriptionLabel')}{' '}
            <span className="font-normal text-gray-400">{t('optional')}</span>
          </span>
        }>
          <input
            className={FIELD_CLS}
            placeholder={t('descriptionPlaceholder')}
            value={form.description ?? ''}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />
        </FormField>
      </AdminFormDrawer>
      {confirmDialog}
    </AdminPageLayout>
  );
}
