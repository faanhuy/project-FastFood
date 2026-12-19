import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FiEdit2, FiGift, FiPlus, FiToggleLeft, FiToggleRight, FiTrash2 } from 'react-icons/fi';
import AdminLayout from '../../components/AdminLayout';
import { ProductSelect } from '../../components/admin/ProductSelect';
import { Modal, PageLoading } from '../../components/ui';
import { useConfirm } from '../../hooks/useConfirm';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import { adminLoyaltyService } from '../../services/adminLoyaltyService';
import type { VoucherTemplatePayload } from '../../services/adminLoyaltyService';
import { adminUserService, type UserDto } from '../../services/adminUserService';
import { categoryService } from '../../services/productService';
import type {
  LoyaltyDiscountType,
  UserVoucherDto,
  VoucherTemplateDto,
} from '../../types/loyalty';
import type { CategoryDto } from '../../types/product';
import { formatDateTime, formatPrice } from '../../utils/formatters';
import { getApiError } from '../../utils/errorHandler';

const INPUT_CLS =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-200';

const DISCOUNT_TYPES: LoyaltyDiscountType[] = ['Percentage', 'FixedAmount'];

interface VoucherForm {
  name: string;
  description: string;
  discountType: LoyaltyDiscountType;
  discountValue: string;
  maxDiscount: string;
  minOrderValue: string;
  validDays: string;
  productId: string;
  categoryId: string;
}

function nullableText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function emptyForm(): VoucherForm {
  return {
    name: '',
    description: '',
    discountType: 'Percentage',
    discountValue: '',
    maxDiscount: '',
    minOrderValue: '0',
    validDays: '30',
    productId: '',
    categoryId: '',
  };
}

export default function AdminVoucherTemplatePage() {
  const { t } = useTranslation(['admin', 'common']);
  const { confirm, ConfirmDialog } = useConfirm();
  const { markDirty, resetDirty, guardClose } = useUnsavedChangesGuard(confirm);

  const [templates, setTemplates] = useState<VoucherTemplateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<VoucherForm | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);

  const [categories, setCategories] = useState<CategoryDto[]>([]);

  // Cấp voucher: chọn voucher trước, sau đó chọn khách từ danh sách tải sẵn.
  const [grantTemplate, setGrantTemplate] = useState<VoucherTemplateDto | null>(null);
  const [customers, setCustomers] = useState<UserDto[]>([]);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerPage, setCustomerPage] = useState(1);
  const [customerTotalPages, setCustomerTotalPages] = useState(1);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [granting, setGranting] = useState(false);
  const [grantedVouchers, setGrantedVouchers] = useState<UserVoucherDto[]>([]);

  const load = async () => {
    setLoading(true);
    try {
      setTemplates(await adminLoyaltyService.getVoucherTemplates());
    } catch (err) {
      toast.error(getApiError(err, t('voucherTemplateLoadFailed')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    categoryService
      .getCategories()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  // Tìm khách có debounce; đổi từ khoá thì quay về trang 1.
  useEffect(() => {
    if (!grantTemplate) return;

    let active = true;
    const timer = window.setTimeout(async () => {
      setCustomerLoading(true);
      try {
        const result = await adminUserService.getUsers(
          customerPage,
          10,
          'Customer',
          undefined,
          customerSearch.trim() || undefined
        );
        if (!active) return;
        setCustomers(result.items);
        setCustomerTotalPages(Math.max(1, result.totalPages));
      } catch (err) {
        if (active) toast.error(getApiError(err, t('voucherTemplateCustomerLoadFailed')));
      } finally {
        if (active) setCustomerLoading(false);
      }
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [grantTemplate, customerPage, customerSearch, t]);

  const patchForm = (patch: Partial<VoucherForm>) => {
    markDirty();
    setForm((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const openCreate = () => {
    resetDirty();
    setEditingId(null);
    setForm(emptyForm());
  };

  const openEdit = (template: VoucherTemplateDto) => {
    resetDirty();
    setEditingId(template.id);
    setForm({
      name: template.name,
      description: template.description ?? '',
      discountType: template.discountType,
      discountValue: String(template.discountValue),
      maxDiscount:
        template.maxDiscount === null || template.maxDiscount === undefined
          ? ''
          : String(template.maxDiscount),
      minOrderValue: String(template.minOrderValue),
      validDays: String(template.validDays),
      productId: template.productId ?? '',
      categoryId: template.categoryId ?? '',
    });
  };

  const closeForm = () => {
    if (saving) return;
    setForm(null);
    setEditingId(null);
    resetDirty();
  };

  const handleSubmit = async () => {
    if (!form) return;

    const name = form.name.trim();
    if (!name) {
      toast.error(t('voucherTemplateNameRequired'));
      return;
    }

    const discountValue = Number(form.discountValue);
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      toast.error(t('voucherTemplateDiscountInvalid'));
      return;
    }
    const maxDiscount = form.maxDiscount.trim() === '' ? null : Number(form.maxDiscount);
    if (maxDiscount !== null && (!Number.isFinite(maxDiscount) || maxDiscount < 0)) {
      toast.error(t('voucherTemplateMaxDiscountInvalid'));
      return;
    }
    const minOrderValue = Number(form.minOrderValue);
    if (!Number.isFinite(minOrderValue) || minOrderValue < 0) {
      toast.error(t('voucherTemplateMinOrderInvalid'));
      return;
    }
    const validDays = Number(form.validDays);
    if (!Number.isInteger(validDays) || validDays < 1) {
      toast.error(t('voucherTemplateValidDaysInvalid'));
      return;
    }

    const payload: VoucherTemplatePayload = {
      name,
      description: nullableText(form.description),
      discountType: form.discountType,
      discountValue,
      maxDiscount,
      minOrderValue,
      validDays,
      productId: nullableText(form.productId),
      categoryId: nullableText(form.categoryId),
    };

    setSaving(true);
    try {
      if (editingId) {
        await adminLoyaltyService.updateVoucherTemplate(editingId, payload);
        toast.success(t('voucherTemplateUpdated'));
      } else {
        await adminLoyaltyService.createVoucherTemplate(payload);
        toast.success(t('voucherTemplateCreated'));
      }
      setForm(null);
      setEditingId(null);
      await load();
    } catch (err) {
      toast.error(getApiError(err, t('voucherTemplateSaveFailed')));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (template: VoucherTemplateDto) => {
    const ok = await confirm({
      title: t('voucherTemplateToggleTitle'),
      message: t('voucherTemplateToggleMessage', { name: template.name }),
      variant: 'warning',
      confirmLabel: template.isActive ? t('deactivate') : t('activate'),
      cancelLabel: t('common:cancel'),
    });
    if (!ok) return;

    setActionId(template.id);
    try {
      await adminLoyaltyService.setVoucherTemplateActive(template.id, !template.isActive);
      toast.success(t('voucherTemplateToggled'));
      await load();
    } catch (err) {
      toast.error(getApiError(err, t('voucherTemplateToggleFailed')));
    } finally {
      setActionId(null);
    }
  };

  const handleDelete = async (template: VoucherTemplateDto) => {
    const ok = await confirm({
      title: t('voucherTemplateDeleteTitle'),
      message: t('voucherTemplateDeleteMessage', { name: template.name }),
      variant: 'danger',
      confirmLabel: t('common:delete'),
      cancelLabel: t('common:cancel'),
    });
    if (!ok) return;

    setActionId(template.id);
    try {
      await adminLoyaltyService.deleteVoucherTemplate(template.id);
      toast.success(t('voucherTemplateDeleted'));
      await load();
    } catch (err) {
      toast.error(getApiError(err, t('voucherTemplateDeleteFailed')));
    } finally {
      setActionId(null);
    }
  };

  const openGrant = (template: VoucherTemplateDto) => {
    setGrantTemplate(template);
    setGrantedVouchers([]);
    setSelectedUserIds([]);
    setCustomerSearch('');
    setCustomerPage(1);
    setCustomers([]);
  };

  const closeGrant = () => {
    if (granting) return;
    setGrantTemplate(null);
  };

  const toggleCustomer = (userId: string) =>
    setSelectedUserIds((current) =>
      current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId]
    );

  // Danh sách phân trang: đã chọn thì giữ qua các trang, nút này chỉ tác động trang đang xem.
  const allPageSelected =
    customers.length > 0 && customers.every((customer) => selectedUserIds.includes(customer.id));

  const togglePage = () =>
    setSelectedUserIds((current) => {
      const pageIds = customers.map((customer) => customer.id);
      return allPageSelected
        ? current.filter((id) => !pageIds.includes(id))
        : Array.from(new Set([...current, ...pageIds]));
    });

  const handleGrant = async () => {
    if (!grantTemplate) return;
    if (selectedUserIds.length === 0) {
      toast.error(t('voucherTemplateGrantCustomerRequired'));
      return;
    }

    setGranting(true);
    try {
      const vouchers = await adminLoyaltyService.grantVoucher(
        selectedUserIds,
        grantTemplate.id
      );
      setGrantedVouchers(vouchers);
      toast.success(t('voucherTemplateGrantSuccess'));
    } catch (err) {
      toast.error(getApiError(err, t('voucherTemplateGrantFailed')));
    } finally {
      setGranting(false);
    }
  };

  return (
    <AdminLayout title={t('voucherTemplateTitle')}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-500">{t('voucherTemplateSubtitle')}</p>
        <button
          onClick={openCreate}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
        >
          <FiPlus size={15} aria-hidden />
          {t('voucherTemplateCreate')}
        </button>
      </div>

      <div className="mb-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-100">
        <h3 className="mb-1 text-sm font-semibold text-gray-800">{t('voucherTemplateGrantTitle')}</h3>
        <p className="text-xs text-gray-500">{t('voucherTemplateGrantHint')}</p>
      </div>

      {loading ? (
        <PageLoading label={t('common:loading')} />
      ) : templates.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-white py-14 text-center text-sm text-gray-400">
          {t('voucherTemplateEmpty')}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-gray-100">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b bg-gray-50">
                <th className="px-4 py-3 text-left font-semibold text-gray-600">
                  {t('voucherTemplateName')}
                </th>
                <th className="px-4 py-3 text-left font-semibold text-gray-600">
                  {t('voucherTemplateColDiscount')}
                </th>
                <th className="px-4 py-3 text-left font-semibold text-gray-600">
                  {t('voucherTemplateColCondition')}
                </th>
                <th className="px-4 py-3 text-left font-semibold text-gray-600">
                  {t('voucherTemplateValidDays')}
                </th>
                <th className="px-4 py-3 text-center font-semibold text-gray-600">
                  {t('status')}
                </th>
                <th className="px-4 py-3 text-right font-semibold text-gray-600">
                  {t('actions')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {templates.map((template) => (
                <tr key={template.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <button
                      onClick={() => openGrant(template)}
                      className="text-left font-medium text-gray-800 transition-colors hover:text-rose-600"
                    >
                      {template.name}
                    </button>
                    {template.description && (
                      <div className="max-w-[260px] truncate text-xs text-gray-400">
                        {template.description}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-rose-600">
                      {template.discountType === 'Percentage'
                        ? `${template.discountValue}%`
                        : formatPrice(template.discountValue)}
                    </div>
                    {template.maxDiscount !== null && template.maxDiscount !== undefined && (
                      <div className="text-xs text-gray-400">
                        {t('voucherTemplateMaxDiscountShort', {
                          amount: formatPrice(template.maxDiscount),
                        })}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600">
                    {template.minOrderValue > 0
                      ? t('voucherTemplateConditionFrom', {
                          amount: formatPrice(template.minOrderValue),
                        })
                      : t('voucherTemplateNoMinOrder')}
                    {template.productId && (
                      <div className="text-gray-400">
                        {t('voucherTemplateProductShort', { id: template.productId })}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {t('voucherTemplateValidDaysShort', { count: template.validDays })}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                        template.isActive
                          ? 'bg-green-100 text-green-700'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {template.isActive ? t('active') : t('inactive')}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => openGrant(template)}
                        className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
                        title={t('voucherTemplateGrantAction')}
                        aria-label={t('voucherTemplateGrantAction')}
                      >
                        <FiGift size={14} aria-hidden />
                      </button>
                      <button
                        onClick={() => openEdit(template)}
                        className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-gray-100 hover:text-rose-600"
                        title={t('edit')}
                        aria-label={t('edit')}
                      >
                        <FiEdit2 size={14} aria-hidden />
                      </button>
                      <button
                        onClick={() => handleToggle(template)}
                        disabled={actionId === template.id}
                        className={`rounded-lg p-2 transition-colors disabled:opacity-50 ${
                          template.isActive
                            ? 'text-green-600 hover:bg-green-50'
                            : 'text-gray-400 hover:bg-gray-100 hover:text-gray-600'
                        }`}
                        title={template.isActive ? t('deactivate') : t('activate')}
                        aria-label={template.isActive ? t('deactivate') : t('activate')}
                      >
                        {template.isActive ? (
                          <FiToggleRight size={16} aria-hidden />
                        ) : (
                          <FiToggleLeft size={16} aria-hidden />
                        )}
                      </button>
                      <button
                        onClick={() => handleDelete(template)}
                        disabled={actionId === template.id}
                        className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                        title={t('delete')}
                        aria-label={t('delete')}
                      >
                        <FiTrash2 size={14} aria-hidden />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        isOpen={form !== null}
        onClose={() => void guardClose(closeForm)}
        title={editingId ? t('voucherTemplateEditTitle') : t('voucherTemplateCreate')}
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <button
              onClick={() => void guardClose(closeForm)}
              disabled={saving}
              className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200 disabled:opacity-50"
            >
              {t('common:cancel')}
            </button>
            <button
              onClick={() => void handleSubmit()}
              disabled={saving}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {saving ? t('saving') : t('save')}
            </button>
          </div>
        }
      >
        {form && (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-600">
                {t('voucherTemplateName')}
              </label>
              <input
                value={form.name}
                onChange={(event) => patchForm({ name: event.target.value })}
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-600">
                {t('voucherTemplateDescription')}
              </label>
              <textarea
                value={form.description}
                onChange={(event) => patchForm({ description: event.target.value })}
                rows={2}
                className={INPUT_CLS}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('voucherTemplateDiscountType')}
                </label>
                <select
                  value={form.discountType}
                  onChange={(event) =>
                    patchForm({ discountType: event.target.value as LoyaltyDiscountType })
                  }
                  className={INPUT_CLS}
                >
                  {DISCOUNT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type === 'Percentage' ? t('discountTypePercent') : t('discountTypeFixed')}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('voucherTemplateDiscountValue')}
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={form.discountValue}
                  onChange={(event) => patchForm({ discountValue: event.target.value })}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('voucherTemplateMaxDiscount')}
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={form.maxDiscount}
                  onChange={(event) => patchForm({ maxDiscount: event.target.value })}
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('voucherTemplateMinOrderValue')}
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={form.minOrderValue}
                  onChange={(event) => patchForm({ minOrderValue: event.target.value })}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('voucherTemplateValidDays')}
                </label>
                <input
                  type="number"
                  min={1}
                  value={form.validDays}
                  onChange={(event) => patchForm({ validDays: event.target.value })}
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('voucherTemplateProductId')}
                </label>
                <ProductSelect
                  value={form.productId}
                  onChange={(value) => patchForm({ productId: value })}
                  className={INPUT_CLS}
                  placeholder={t('voucherTemplateAnyProduct')}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('voucherTemplateCategoryId')}
                </label>
                <select
                  value={form.categoryId}
                  onChange={(event) => patchForm({ categoryId: event.target.value })}
                  className={INPUT_CLS}
                >
                  <option value="">{t('voucherTemplateAnyCategory')}</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                  {form.categoryId && !categories.some((category) => category.id === form.categoryId) && (
                    <option value={form.categoryId}>{form.categoryId}</option>
                  )}
                </select>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={grantTemplate !== null}
        onClose={closeGrant}
        title={t('voucherTemplateGrantModalTitle')}
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <button
              onClick={closeGrant}
              disabled={granting}
              className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200 disabled:opacity-50"
            >
              {t('common:close')}
            </button>
            <button
              onClick={() => void handleGrant()}
              disabled={granting || selectedUserIds.length === 0 || grantedVouchers.length > 0}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {granting
                ? t('voucherTemplateGranting')
                : selectedUserIds.length > 1
                  ? t('voucherTemplateGrantButtonCount', { count: selectedUserIds.length })
                  : t('voucherTemplateGrantButton')}
            </button>
          </div>
        }
      >
        {grantTemplate && (
          <div className="space-y-3">
            <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2">
              <p className="text-sm font-semibold text-rose-700">{grantTemplate.name}</p>
              <p className="text-xs text-rose-500">
                {grantTemplate.discountType === 'Percentage'
                  ? `${grantTemplate.discountValue}%`
                  : formatPrice(grantTemplate.discountValue)}
                {' · '}
                {t('voucherTemplateValidDaysShort', { count: grantTemplate.validDays })}
              </p>
            </div>

            {grantedVouchers.length > 0 ? (
              <div className="rounded-xl border border-green-200 bg-green-50 px-3 py-3 text-sm text-green-700">
                <p className="font-semibold">
                  {t('voucherTemplateGrantedCount', { count: grantedVouchers.length })}
                </p>
                <div className="mt-2 max-h-44 space-y-1 overflow-y-auto pr-1">
                  {grantedVouchers.map((voucher) => (
                    <p key={voucher.id} className="font-mono text-sm font-bold tracking-wide">
                      {voucher.code}
                    </p>
                  ))}
                </div>
                <p className="mt-1 text-xs text-green-600">
                  {grantedVouchers[0].name} ·{' '}
                  {t('voucherTemplateGrantExpires', {
                    date: formatDateTime(grantedVouchers[0].expiresAt),
                  })}
                </p>
                <button
                  onClick={() => {
                    setGrantedVouchers([]);
                    setSelectedUserIds([]);
                  }}
                  className="mt-2 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-green-700 ring-1 ring-green-200 hover:bg-green-100"
                >
                  {t('voucherTemplateGrantAnother')}
                </button>
              </div>
            ) : (
              <>
                <input
                  value={customerSearch}
                  onChange={(event) => {
                    setCustomerSearch(event.target.value);
                    setCustomerPage(1);
                  }}
                  placeholder={t('voucherTemplateGrantSearch')}
                  className={INPUT_CLS}
                />

                <div className="flex items-center justify-between gap-2 text-xs text-gray-500">
                  <span>{t('voucherTemplateGrantSelected', { count: selectedUserIds.length })}</span>
                  <button
                    type="button"
                    onClick={togglePage}
                    disabled={customers.length === 0}
                    className="font-semibold text-rose-600 hover:underline disabled:opacity-40"
                  >
                    {allPageSelected
                      ? t('voucherTemplateGrantClearPage')
                      : t('voucherTemplateGrantSelectPage')}
                  </button>
                </div>

                {customerLoading ? (
                  <p className="py-8 text-center text-sm text-gray-400">{t('common:loading')}</p>
                ) : customers.length === 0 ? (
                  <p className="py-8 text-center text-sm text-gray-400">
                    {t('voucherTemplateGrantNoCustomers')}
                  </p>
                ) : (
                  <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                    {customers.map((customer) => {
                      const selected = selectedUserIds.includes(customer.id);
                      return (
                        <label
                          key={customer.id}
                          className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 transition-colors ${
                            selected
                              ? 'border-rose-300 bg-rose-50'
                              : 'border-gray-200 hover:bg-gray-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleCustomer(customer.id)}
                            className="accent-rose-600"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-gray-800">
                              {customer.lastName} {customer.firstName}
                            </p>
                            <p className="truncate text-xs text-gray-400">{customer.email}</p>
                          </div>
                          {customer.isBanned && (
                            <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-600">
                              {t('bannedStatus')}
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                )}

                {customerTotalPages > 1 && (
                  <div className="flex items-center justify-center gap-2">
                    <button
                      disabled={customerPage <= 1 || customerLoading}
                      onClick={() => setCustomerPage((page) => page - 1)}
                      className="rounded-lg border px-3 py-1 text-xs text-gray-600 disabled:opacity-40"
                    >
                      {t('common:back')}
                    </button>
                    <span className="text-xs text-gray-500">
                      {customerPage}/{customerTotalPages}
                    </span>
                    <button
                      disabled={customerPage >= customerTotalPages || customerLoading}
                      onClick={() => setCustomerPage((page) => page + 1)}
                      className="rounded-lg border px-3 py-1 text-xs text-gray-600 disabled:opacity-40"
                    >
                      {t('common:next')}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog />
    </AdminLayout>
  );
}
