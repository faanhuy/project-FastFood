import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  FiCheck,
  FiChevronDown,
  FiChevronUp,
  FiEdit2,
  FiPlus,
  FiToggleLeft,
  FiToggleRight,
  FiTrash2,
  FiX,
} from 'react-icons/fi';
import AdminLayout from '../../components/AdminLayout';
import { Modal, PageLoading } from '../../components/ui';
import ImageUploadField from '../../components/common/ImageUploadField';
import { useConfirm } from '../../hooks/useConfirm';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import { adminLoyaltyService } from '../../services/adminLoyaltyService';
import { imageService } from '../../services/imageService';
import type { MembershipProgramPayload } from '../../services/adminLoyaltyService';
import type { MembershipProgramDto } from '../../types/loyalty';
import { formatDateTime, formatPrice } from '../../utils/formatters';
import { getApiError } from '../../utils/errorHandler';

const INPUT_CLS =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-200';

interface TierRow {
  name: string;
  minSpend: string;
  level: string;
  color: string;
  iconUrl: string;
  benefitsJson: string;
}

interface MembershipForm {
  name: string;
  startAt: string;
  endAt: string;
  tiers: TierRow[];
}

function toInputValue(value?: string | null): string {
  return value ? value.slice(0, 16) : '';
}

// Giữ nguyên giờ địa phương gửi lên backend (không đổi sang UTC bằng toISOString()).
function toApiValue(value: string): string | null {
  if (!value) return null;
  return value.length === 16 ? `${value}:00` : value;
}

function nullableText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

// Quyền lợi hạng lưu dạng JSON array key; UI cho chọn bằng chip thay vì gõ JSON.
const BENEFIT_OPTIONS = [
  'freeShipping',
  'discountVoucher',
  'birthdayGift',
  'doublePoints',
  'prioritySupport',
  'earlyAccess',
  'exclusiveDeals',
  'freeSpinTicket',
] as const;

const isKnownBenefit = (value: string): boolean =>
  (BENEFIT_OPTIONS as readonly string[]).includes(value);

/** Đọc JSON array mới; dữ liệu cũ dạng text/JSON object được giữ như một quyền lợi tự nhập. */
function parseBenefits(value: string): string[] {
  const trimmed = value.trim();
  if (!trimmed) return [];
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is string => typeof item === 'string' && item.trim().length > 0
      );
    }
  } catch {
    // Không phải JSON: giữ nguyên chuỗi cũ.
  }
  return [trimmed];
}

function serializeBenefits(items: string[]): string {
  return items.length > 0 ? JSON.stringify(items) : '';
}

function emptyTier(level: number): TierRow {
  return {
    name: '',
    minSpend: '0',
    level: String(level),
    color: '',
    iconUrl: '',
    benefitsJson: '',
  };
}

function emptyForm(): MembershipForm {
  return { name: '', startAt: '', endAt: '', tiers: [emptyTier(0)] };
}

export default function AdminMembershipProgramPage() {
  const { t } = useTranslation(['admin', 'common']);
  const { confirm, ConfirmDialog } = useConfirm();
  const { markDirty, resetDirty, guardClose } = useUnsavedChangesGuard(confirm);

  const [programs, setPrograms] = useState<MembershipProgramDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<MembershipForm | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [expandedTiers, setExpandedTiers] = useState<Set<number>>(new Set());

  const load = async () => {
    setLoading(true);
    try {
      setPrograms(await adminLoyaltyService.getMembershipPrograms());
    } catch (err) {
      toast.error(getApiError(err, t('membershipLoadFailed')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const patchForm = (patch: Partial<MembershipForm>) => {
    markDirty();
    setForm((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const updateTier = (index: number, patch: Partial<TierRow>) => {
    markDirty();
    setForm((prev) =>
      prev
        ? {
            ...prev,
            tiers: prev.tiers.map((row, rowIndex) =>
              rowIndex === index ? { ...row, ...patch } : row,
            ),
          }
        : prev,
    );
  };

  const addTier = () => {
    markDirty();
    setForm((prev) => (prev ? { ...prev, tiers: [...prev.tiers, emptyTier(prev.tiers.length)] } : prev));
  };

  const removeTier = (index: number) => {
    markDirty();
    setForm((prev) =>
      prev ? { ...prev, tiers: prev.tiers.filter((_, rowIndex) => rowIndex !== index) } : prev,
    );
  };

  const toggleTierDetails = (index: number) =>
    setExpandedTiers((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  const benefitLabel = (key: string) =>
    isKnownBenefit(key) ? t(`membershipBenefit_${key}`) : key;

  const formatBenefits = (value: string) => parseBenefits(value).map(benefitLabel).join(' · ');

  const toggleBenefit = (index: number, row: TierRow, key: string) => {
    const current = parseBenefits(row.benefitsJson);
    const next = current.includes(key)
      ? current.filter((item) => item !== key)
      : [...current, key];
    updateTier(index, { benefitsJson: serializeBenefits(next) });
  };

  const openCreate = () => {
    resetDirty();
    setEditingId(null);
    setExpandedTiers(new Set([0]));
    setForm(emptyForm());
  };

  const openEdit = (program: MembershipProgramDto) => {
    resetDirty();
    setEditingId(program.id);
    setExpandedTiers(new Set());
    setForm({
      name: program.name,
      startAt: toInputValue(program.startAt),
      endAt: toInputValue(program.endAt),
      tiers: program.tiers.map((tier) => ({
        name: tier.name,
        minSpend: String(tier.minSpend),
        level: String(tier.level),
        color: tier.color ?? '',
        iconUrl: tier.iconUrl ?? '',
        benefitsJson: tier.benefitsJson ?? '',
      })),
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
      toast.error(t('membershipNameRequired'));
      return;
    }
    if (form.startAt && form.endAt && form.endAt <= form.startAt) {
      toast.error(t('membershipTimeInvalid'));
      return;
    }

    for (const [index, row] of form.tiers.entries()) {
      const position = index + 1;
      const minSpend = Number(row.minSpend);
      const level = Number(row.level);

      if (!row.name.trim()) {
        toast.error(t('membershipTierNameRequired', { index: position }));
        return;
      }
      if (!Number.isFinite(minSpend) || minSpend < 0) {
        toast.error(t('membershipTierMinSpendInvalid', { index: position }));
        return;
      }
      if (!Number.isInteger(level) || level < 0) {
        toast.error(t('membershipTierLevelInvalid', { index: position }));
        return;
      }
    }

    const payload: MembershipProgramPayload = {
      name,
      startAt: toApiValue(form.startAt),
      endAt: toApiValue(form.endAt),
      tiers: form.tiers.map((row) => ({
        name: row.name.trim(),
        minSpend: Number(row.minSpend),
        level: Number(row.level),
        color: nullableText(row.color),
        iconUrl: nullableText(row.iconUrl),
        benefitsJson: nullableText(row.benefitsJson),
      })),
    };

    setSaving(true);
    try {
      if (editingId) {
        await adminLoyaltyService.updateMembershipProgram(editingId, payload);
        toast.success(t('membershipUpdated'));
      } else {
        await adminLoyaltyService.createMembershipProgram(payload);
        toast.success(t('membershipCreated'));
      }
      setForm(null);
      setEditingId(null);
      await load();
    } catch (err) {
      toast.error(getApiError(err, t('membershipSaveFailed')));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (program: MembershipProgramDto) => {
    const ok = await confirm({
      title: t('membershipToggleTitle'),
      message: t('membershipToggleMessage', { name: program.name }),
      variant: 'warning',
      confirmLabel: program.isActive ? t('deactivate') : t('activate'),
      cancelLabel: t('common:cancel'),
    });
    if (!ok) return;

    setActionId(program.id);
    try {
      await adminLoyaltyService.setMembershipProgramActive(program.id, !program.isActive);
      toast.success(t('membershipToggled'));
      await load();
    } catch (err) {
      toast.error(getApiError(err, t('membershipToggleFailed')));
    } finally {
      setActionId(null);
    }
  };

  const handleDelete = async (program: MembershipProgramDto) => {
    const ok = await confirm({
      title: t('membershipDeleteTitle'),
      message: t('membershipDeleteMessage', { name: program.name }),
      variant: 'danger',
      confirmLabel: t('common:delete'),
      cancelLabel: t('common:cancel'),
    });
    if (!ok) return;

    setActionId(program.id);
    try {
      await adminLoyaltyService.deleteMembershipProgram(program.id);
      toast.success(t('membershipDeleted'));
      await load();
    } catch (err) {
      toast.error(getApiError(err, t('membershipDeleteFailed')));
    } finally {
      setActionId(null);
    }
  };

  const previewTiers = form
    ? [...form.tiers]
        .map((tier) => ({ ...tier, minSpendNumber: Number(tier.minSpend) || 0 }))
        .sort((a, b) => a.minSpendNumber - b.minSpendNumber)
    : [];

  // Giữ index gốc để update/remove đúng row dù hiển thị theo mốc chi tiêu.
  const tierRows = form
    ? form.tiers
        .map((row, index) => ({ row, index, minSpend: Number(row.minSpend) || 0 }))
        .sort((a, b) => a.minSpend - b.minSpend)
    : [];

  return (
    <AdminLayout title={t('membershipTitle')}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-500">{t('membershipSubtitle')}</p>
        <button
          onClick={openCreate}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
        >
          <FiPlus size={15} aria-hidden />
          {t('membershipCreate')}
        </button>
      </div>

      {loading ? (
        <PageLoading label={t('common:loading')} />
      ) : programs.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-white py-14 text-center text-sm text-gray-400">
          {t('membershipEmpty')}
        </div>
      ) : (
        <div className="grid gap-3">
          {programs.map((program) => (
            <div
              key={program.id}
              className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-100"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-gray-800">{program.name}</h3>
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                        program.isActive
                          ? 'bg-green-100 text-green-700'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {program.isActive ? t('active') : t('inactive')}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-gray-500">
                    {program.startAt || program.endAt
                      ? `${program.startAt ? formatDateTime(program.startAt) : '…'} → ${
                          program.endAt ? formatDateTime(program.endAt) : '…'
                        }`
                      : t('membershipNoTimeLimit')}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-500">
                      {t('membershipTierCount', { count: program.tiers.length })}
                    </span>
                    {[...program.tiers]
                      .sort((a, b) => a.minSpend - b.minSpend)
                      .map((tier) => (
                        <span
                          key={tier.id}
                          className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700"
                        >
                          <span
                            className="inline-block h-2 w-2 rounded-full"
                            style={{ backgroundColor: tier.color || '#e11d48' }}
                          />
                          {tier.name} · {formatPrice(tier.minSpend)}
                        </span>
                      ))}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    onClick={() => openEdit(program)}
                    className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-gray-100 hover:text-rose-600"
                    title={t('edit')}
                    aria-label={t('edit')}
                  >
                    <FiEdit2 size={14} aria-hidden />
                  </button>
                  <button
                    onClick={() => handleToggle(program)}
                    disabled={actionId === program.id}
                    className={`rounded-lg p-2 transition-colors disabled:opacity-50 ${
                      program.isActive
                        ? 'text-green-600 hover:bg-green-50'
                        : 'text-gray-400 hover:bg-gray-100 hover:text-gray-600'
                    }`}
                    title={program.isActive ? t('deactivate') : t('activate')}
                    aria-label={program.isActive ? t('deactivate') : t('activate')}
                  >
                    {program.isActive ? (
                      <FiToggleRight size={16} aria-hidden />
                    ) : (
                      <FiToggleLeft size={16} aria-hidden />
                    )}
                  </button>
                  <button
                    onClick={() => handleDelete(program)}
                    disabled={actionId === program.id}
                    className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                    title={t('delete')}
                    aria-label={t('delete')}
                  >
                    <FiTrash2 size={14} aria-hidden />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={form !== null}
        onClose={() => void guardClose(closeForm)}
        title={editingId ? t('membershipEditTitle') : t('membershipCreate')}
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
          <div className="space-y-4">
            <p className="rounded-lg bg-rose-50/60 px-3 py-2 text-[11px] text-rose-600">
              {t('previewFirstHint')}
            </p>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-600">
                {t('membershipName')}
              </label>
              <input
                value={form.name}
                onChange={(event) => patchForm({ name: event.target.value })}
                className={INPUT_CLS}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('membershipStartAt')}
                </label>
                <input
                  type="datetime-local"
                  value={form.startAt}
                  onChange={(event) => patchForm({ startAt: event.target.value })}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('membershipEndAt')}
                </label>
                <input
                  type="datetime-local"
                  value={form.endAt}
                  onChange={(event) => patchForm({ endAt: event.target.value })}
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div className="space-y-3 border-t pt-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-gray-700">{t('membershipTiers')}</h4>
                <button
                  type="button"
                  onClick={addTier}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-100"
                >
                  <FiPlus size={13} aria-hidden />
                  {t('membershipAddTier')}
                </button>
              </div>

              {/* Thang hạng xem trước trước khi mở chi tiết từng hạng. */}
              <div className="rounded-xl border border-rose-100 bg-rose-50/60 p-3">
                <h4 className="mb-2 text-xs font-semibold text-rose-700">{t('membershipPreview')}</h4>
                {previewTiers.length === 0 ? (
                  <p className="text-xs text-rose-400">{t('membershipPreviewEmpty')}</p>
                ) : (
                  <ul className="space-y-1.5">
                    {previewTiers.map((tier, index) => (
                      <li
                        key={index}
                        className="flex flex-wrap items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs"
                      >
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: tier.color || '#e11d48' }}
                        />
                        <span className="font-semibold text-gray-700">
                          {tier.name || t('membershipTierUnnamed')}
                        </span>
                        <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500">
                          {t('membershipPreviewLevel', { level: tier.level || '0' })}
                        </span>
                        <span className="text-gray-500">
                          {t('membershipPreviewFrom', { amount: formatPrice(tier.minSpendNumber) })}
                        </span>
                        {tier.benefitsJson && (
                          <span className="truncate text-gray-400">{formatBenefits(tier.benefitsJson)}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {form.tiers.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-gray-400">
                  {t('membershipTierEmpty')}
                </p>
              ) : (
                tierRows.map(({ row, index, minSpend }) => {
                  const expanded = expandedTiers.has(index);
                  const benefits = parseBenefits(row.benefitsJson);
                  const customBenefits = benefits.filter((item) => !isKnownBenefit(item));

                  return (
                    <div key={index} className="overflow-hidden rounded-xl border border-gray-200">
                      {/* Preview trước: tên hạng, mốc chi tiêu, quyền lợi. */}
                      <div className="flex items-center gap-3 p-3">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-inner"
                          style={{ backgroundColor: row.color || '#e11d48' }}
                        >
                          {row.level || 0}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-gray-800">
                            {row.name || t('membershipTierUnnamed')}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-gray-500">
                            {t('membershipPreviewFrom', { amount: formatPrice(minSpend) })}
                            {row.benefitsJson ? ` · ${formatBenefits(row.benefitsJson)}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleTierDetails(index)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-gray-200 px-2 py-1.5 text-[11px] font-semibold text-gray-600 transition-colors hover:bg-gray-50"
                        >
                          {expanded ? <FiChevronUp size={12} /> : <FiChevronDown size={12} />}
                          {expanded ? t('hideDetails') : t('details')}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeTier(index)}
                          className="rounded-lg p-1.5 text-red-500 transition-colors hover:bg-red-50"
                          title={t('membershipRemoveTier')}
                          aria-label={t('membershipRemoveTier')}
                        >
                          <FiTrash2 size={14} aria-hidden />
                        </button>
                      </div>

                      {expanded && (
                        <div className="grid grid-cols-2 gap-2 border-t border-gray-100 bg-gray-50/60 p-3 md:grid-cols-4">
                          <label className="col-span-2 text-[11px] font-medium text-gray-500">
                            {t('membershipTierName')}
                            <input
                              value={row.name}
                              onChange={(event) =>
                                updateTier(index, { name: event.target.value })
                              }
                              className={INPUT_CLS}
                            />
                          </label>
                          <label className="text-[11px] font-medium text-gray-500">
                            {t('membershipTierMinSpend')}
                            <input
                              type="number"
                              min={0}
                              value={row.minSpend}
                              onChange={(event) =>
                                updateTier(index, { minSpend: event.target.value })
                              }
                              className={INPUT_CLS}
                            />
                          </label>
                          <label className="text-[11px] font-medium text-gray-500">
                            {t('membershipTierLevel')}
                            <input
                              type="number"
                              min={0}
                              value={row.level}
                              onChange={(event) =>
                                updateTier(index, { level: event.target.value })
                              }
                              className={INPUT_CLS}
                            />
                          </label>
                          <label className="text-[11px] font-medium text-gray-500">
                            {t('membershipTierColor')}
                            <input
                              value={row.color}
                              placeholder="#e11d48"
                              onChange={(event) =>
                                updateTier(index, { color: event.target.value })
                              }
                              className={INPUT_CLS}
                            />
                          </label>
                          <div className="text-[11px] font-medium text-gray-500">
                            <p>{t('membershipTierIcon')}</p>
                            <ImageUploadField
                              label={null}
                              currentUrl={row.iconUrl}
                              onUploaded={(url) => updateTier(index, { iconUrl: url ?? '' })}
                              uploadFn={imageService.uploadLoyaltyImage}
                            />
                          </div>
                          <div className="col-span-2 text-[11px] font-medium text-gray-500 md:col-span-4">
                            <p>{t('membershipTierBenefits')}</p>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {BENEFIT_OPTIONS.map((key) => {
                                const selected = benefits.includes(key);
                                return (
                                  <button
                                    key={key}
                                    type="button"
                                    onClick={() => toggleBenefit(index, row, key)}
                                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                      selected
                                        ? 'border-rose-500 bg-rose-500 text-white'
                                        : 'border-gray-200 bg-white text-gray-600 hover:border-rose-300 hover:text-rose-600'
                                    }`}
                                  >
                                    {selected && <FiCheck size={10} />}
                                    {t(`membershipBenefit_${key}`)}
                                  </button>
                                );
                              })}
                              {customBenefits.map((item) => (
                                <button
                                  key={item}
                                  type="button"
                                  onClick={() => toggleBenefit(index, row, item)}
                                  title={t('common:delete')}
                                  className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-700 transition-colors hover:bg-amber-100"
                                >
                                  {item}
                                  <FiX size={10} />
                                </button>
                              ))}
                            </div>
                          </div>
                          <p className="col-span-full text-[11px] text-gray-400">
                            {t('membershipTierFieldHint')}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

          </div>
        )}
      </Modal>

      <ConfirmDialog />
    </AdminLayout>
  );
}
