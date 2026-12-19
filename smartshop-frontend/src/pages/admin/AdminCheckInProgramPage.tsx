import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  FiChevronDown,
  FiChevronUp,
  FiEdit2,
  FiPlus,
  FiTag,
  FiToggleLeft,
  FiToggleRight,
  FiTrash2,
} from 'react-icons/fi';
import AdminLayout from '../../components/AdminLayout';
import { Modal, PageLoading } from '../../components/ui';
import { ProductSelect } from '../../components/admin/ProductSelect';
import ImageUploadField from '../../components/common/ImageUploadField';
import { useConfirm } from '../../hooks/useConfirm';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import { adminLoyaltyService } from '../../services/adminLoyaltyService';
import { imageService } from '../../services/imageService';
import type { CheckInProgramPayload } from '../../services/adminLoyaltyService';
import type {
  CheckInMissPolicy,
  CheckInProgramDto,
  RewardType,
  VoucherTemplateDto,
} from '../../types/loyalty';
import { formatDateTime, formatPrice } from '../../utils/formatters';
import { getApiError } from '../../utils/errorHandler';

const INPUT_CLS =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-200';

const REWARD_TYPES: RewardType[] = ['Points', 'SpinTicket', 'Voucher', 'Product', 'Combo'];
const MISS_POLICIES: CheckInMissPolicy[] = ['KeepStreak', 'ResetStreak'];

interface RewardRow {
  dayIndex: string;
  label: string;
  rewardType: RewardType;
  points: string;
  spinTickets: string;
  voucherTemplateId: string;
  productId: string;
  quantity: string;
  imageUrl: string;
}

interface CheckInForm {
  name: string;
  description: string;
  startAt: string;
  endAt: string;
  missPolicy: CheckInMissPolicy;
  cycleDays: string;
  loopAfterCycle: boolean;
  rewards: RewardRow[];
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

// Date -> "YYYY-MM-DDThh:mm" theo giờ địa phương cho <input type="datetime-local">.
function toLocalInput(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

// API trả ISO string; input chỉ nhận 16 ký tự đầu.
function toInputValue(value?: string | null): string {
  return value ? value.slice(0, 16) : '';
}

// Giữ nguyên giờ địa phương gửi lên backend (không đổi sang UTC bằng toISOString()).
function toApiValue(value: string): string {
  if (!value) return '';
  return value.length === 16 ? `${value}:00` : value;
}

function defaultTime(daysFromNow: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  return toLocalInput(date);
}

function nullableText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Backend nhận Guid? nên chuỗi không phải GUID sẽ làm vỡ model binding (400)
// trước khi vào handler. Chặn ở client để báo lỗi rõ ràng.
function isGuid(value: string): boolean {
  return GUID_RE.test(value.trim());
}

function emptyReward(dayIndex: number): RewardRow {
  return {
    dayIndex: String(dayIndex),
    label: '',
    rewardType: 'Points',
    points: '0',
    spinTickets: '0',
    voucherTemplateId: '',
    productId: '',
    quantity: '1',
    imageUrl: '',
  };
}

function emptyForm(): CheckInForm {
  return {
    name: '',
    description: '',
    startAt: defaultTime(0),
    endAt: defaultTime(7),
    missPolicy: 'KeepStreak',
    cycleDays: '7',
    loopAfterCycle: true,
    rewards: [emptyReward(1)],
  };
}

function statusBadge(active: boolean, activeLabel: string, inactiveLabel: string) {
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
        active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
      }`}
    >
      {active ? activeLabel : inactiveLabel}
    </span>
  );
}

export default function AdminCheckInProgramPage() {
  const { t } = useTranslation(['admin', 'common']);
  const { confirm, ConfirmDialog } = useConfirm();
  const { markDirty, resetDirty, guardClose } = useUnsavedChangesGuard(confirm);

  const [programs, setPrograms] = useState<CheckInProgramDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<CheckInForm | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [voucherTemplates, setVoucherTemplates] = useState<VoucherTemplateDto[]>([]);
  const [expandedRewards, setExpandedRewards] = useState<Set<number>>(new Set());

  const load = async () => {
    setLoading(true);
    try {
      const [programList, templates] = await Promise.all([
        adminLoyaltyService.getCheckInPrograms(),
        adminLoyaltyService.getVoucherTemplates(),
      ]);
      setPrograms(programList);
      setVoucherTemplates(templates);
    } catch (err) {
      toast.error(getApiError(err, t('checkInLoadFailed')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const patchForm = (patch: Partial<CheckInForm>) => {
    markDirty();
    setForm((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const updateReward = (index: number, patch: Partial<RewardRow>) => {
    markDirty();
    setForm((prev) =>
      prev
        ? {
            ...prev,
            rewards: prev.rewards.map((row, rowIndex) =>
              rowIndex === index ? { ...row, ...patch } : row,
            ),
          }
        : prev,
    );
  };

  const addReward = () => {
    markDirty();
    setForm((prev) =>
      prev
        ? {
            ...prev,
            rewards: [
              ...prev.rewards,
              emptyReward(
                prev.rewards.reduce((max, row) => Math.max(max, Number(row.dayIndex) || 0), 0) + 1,
              ),
            ],
          }
        : prev,
    );
  };

  const removeReward = (index: number) => {
    markDirty();
    setForm((prev) =>
      prev ? { ...prev, rewards: prev.rewards.filter((_, rowIndex) => rowIndex !== index) } : prev,
    );
  };

  const toggleRewardDetails = (index: number) =>
    setExpandedRewards((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  const openCreate = () => {
    resetDirty();
    setEditingId(null);
    setExpandedRewards(new Set([0]));
    setForm(emptyForm());
  };

  const openEdit = (program: CheckInProgramDto) => {
    resetDirty();
    setEditingId(program.id);
    setExpandedRewards(new Set());
    setForm({
      name: program.name,
      description: program.description ?? '',
      startAt: toInputValue(program.startAt),
      endAt: toInputValue(program.endAt),
      missPolicy: program.missPolicy,
      cycleDays: String(program.cycleDays),
      loopAfterCycle: program.loopAfterCycle,
      rewards: program.rewards.map((reward) => ({
        dayIndex: String(reward.dayIndex),
        label: reward.label,
        rewardType: reward.rewardType,
        points: String(reward.points),
        spinTickets: String(reward.spinTickets),
        voucherTemplateId: reward.voucherTemplateId ?? '',
        productId: reward.productId ?? '',
        quantity: String(reward.quantity),
        imageUrl: reward.imageUrl ?? '',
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
      toast.error(t('checkInNameRequired'));
      return;
    }
    if (!form.startAt || !form.endAt) {
      toast.error(t('checkInTimeRequired'));
      return;
    }
    if (form.endAt <= form.startAt) {
      toast.error(t('checkInTimeInvalid'));
      return;
    }
    const cycleDays = Number(form.cycleDays);
    if (!Number.isInteger(cycleDays) || cycleDays < 1) {
      toast.error(t('checkInCycleInvalid'));
      return;
    }

    for (const [index, row] of form.rewards.entries()) {
      const position = index + 1;
      const dayIndex = Number(row.dayIndex);
      const points = Number(row.points);
      const spinTickets = Number(row.spinTickets);
      const quantity = Number(row.quantity);

      if (!row.label.trim()) {
        toast.error(t('checkInRewardLabelRequired', { index: position }));
        return;
      }
      if (!Number.isInteger(dayIndex) || dayIndex < 1) {
        toast.error(t('checkInRewardDayInvalid', { index: position }));
        return;
      }
      if (
        !Number.isFinite(points) ||
        points < 0 ||
        !Number.isFinite(spinTickets) ||
        spinTickets < 0 ||
        !Number.isFinite(quantity) ||
        quantity < 1
      ) {
        toast.error(t('checkInRewardNumberInvalid', { index: position }));
        return;
      }
      if (row.rewardType === 'Voucher') {
        if (!row.voucherTemplateId.trim()) {
          toast.error(t('checkInRewardVoucherRequired', { index: position }));
          return;
        }
        if (!isGuid(row.voucherTemplateId)) {
          toast.error(t('checkInRewardVoucherInvalid', { index: position }));
          return;
        }
      }
      if (row.rewardType === 'Product' || row.rewardType === 'Combo') {
        if (!row.productId.trim()) {
          toast.error(t('checkInRewardProductRequired', { index: position }));
          return;
        }
        if (!isGuid(row.productId)) {
          toast.error(t('checkInRewardProductInvalid', { index: position }));
          return;
        }
      }
    }

    const payload: CheckInProgramPayload = {
      name,
      description: nullableText(form.description),
      startAt: toApiValue(form.startAt),
      endAt: toApiValue(form.endAt),
      missPolicy: form.missPolicy,
      cycleDays,
      loopAfterCycle: form.loopAfterCycle,
      rewards: form.rewards.map((row) => {
        const isProduct = row.rewardType === 'Product' || row.rewardType === 'Combo';
        return {
          dayIndex: Number(row.dayIndex),
          label: row.label.trim(),
          rewardType: row.rewardType,
          // Chỉ gửi giá trị của loại quà đang chọn; field khác luôn về mặc định.
          points: row.rewardType === 'Points' ? Number(row.points) : 0,
          spinTickets: row.rewardType === 'SpinTicket' ? Number(row.spinTickets) : 0,
          voucherTemplateId:
            row.rewardType === 'Voucher' ? nullableText(row.voucherTemplateId) : null,
          productId: isProduct ? nullableText(row.productId) : null,
          quantity: isProduct ? Number(row.quantity) : 1,
          imageUrl: nullableText(row.imageUrl),
        };
      }),
    };

    setSaving(true);
    try {
      if (editingId) {
        await adminLoyaltyService.updateCheckInProgram(editingId, payload);
        toast.success(t('checkInUpdated'));
      } else {
        await adminLoyaltyService.createCheckInProgram(payload);
        toast.success(t('checkInCreated'));
      }
      setForm(null);
      setEditingId(null);
      await load();
    } catch (err) {
      toast.error(getApiError(err, t('checkInSaveFailed')));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (program: CheckInProgramDto) => {
    const ok = await confirm({
      title: t('checkInToggleTitle'),
      message: t('checkInToggleMessage', { name: program.name }),
      variant: 'warning',
      confirmLabel: program.isActive ? t('deactivate') : t('activate'),
      cancelLabel: t('common:cancel'),
    });
    if (!ok) return;

    setActionId(program.id);
    try {
      await adminLoyaltyService.setCheckInProgramActive(program.id, !program.isActive);
      toast.success(t('checkInToggled'));
      await load();
    } catch (err) {
      toast.error(getApiError(err, t('checkInToggleFailed')));
    } finally {
      setActionId(null);
    }
  };

  const handleDelete = async (program: CheckInProgramDto) => {
    const ok = await confirm({
      title: t('checkInDeleteTitle'),
      message: t('checkInDeleteMessage', { name: program.name }),
      variant: 'danger',
      confirmLabel: t('common:delete'),
      cancelLabel: t('common:cancel'),
    });
    if (!ok) return;

    setActionId(program.id);
    try {
      await adminLoyaltyService.deleteCheckInProgram(program.id);
      toast.success(t('checkInDeleted'));
      await load();
    } catch (err) {
      toast.error(getApiError(err, t('checkInDeleteFailed')));
    } finally {
      setActionId(null);
    }
  };

  return (
    <AdminLayout title={t('checkInTitle')}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-500">{t('checkInSubtitle')}</p>
        <button
          onClick={openCreate}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
        >
          <FiPlus size={15} aria-hidden />
          {t('checkInCreate')}
        </button>
      </div>

      {loading ? (
        <PageLoading label={t('common:loading')} />
      ) : programs.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-white py-14 text-center text-sm text-gray-400">
          {t('checkInEmpty')}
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
                    {statusBadge(program.isActive, t('active'), t('inactive'))}
                  </div>
                  {program.description && (
                    <p className="mt-1 text-xs text-gray-500">{program.description}</p>
                  )}
                  <p className="mt-1 text-xs text-gray-500">
                    {formatDateTime(program.startAt)} → {formatDateTime(program.endAt)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-gray-500">
                    <span className="rounded-full bg-gray-100 px-2 py-0.5">
                      {t('checkInRewardCount', { count: program.rewards.length })}
                    </span>
                    <span className="rounded-full bg-gray-100 px-2 py-0.5">
                      {t('checkInCycleDaysShort', { count: program.cycleDays })}
                    </span>
                    <span className="rounded-full bg-gray-100 px-2 py-0.5">
                      {t(`checkInMissPolicy.${program.missPolicy}`)}
                    </span>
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
        title={editingId ? t('checkInEditTitle') : t('checkInCreate')}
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
                {t('checkInName')}
              </label>
              <input
                value={form.name}
                onChange={(event) => patchForm({ name: event.target.value })}
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-600">
                {t('checkInDescription')}
              </label>
              <textarea
                value={form.description}
                onChange={(event) => patchForm({ description: event.target.value })}
                rows={2}
                className={INPUT_CLS}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('checkInStartAt')}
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
                  {t('checkInEndAt')}
                </label>
                <input
                  type="datetime-local"
                  value={form.endAt}
                  onChange={(event) => patchForm({ endAt: event.target.value })}
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('checkInMissPolicy')}
                </label>
                <select
                  value={form.missPolicy}
                  onChange={(event) =>
                    patchForm({ missPolicy: event.target.value as CheckInMissPolicy })
                  }
                  className={INPUT_CLS}
                >
                  {MISS_POLICIES.map((policy) => (
                    <option key={policy} value={policy}>
                      {t(`checkInMissPolicy.${policy}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('checkInCycleDays')}
                </label>
                <input
                  type="number"
                  min={1}
                  value={form.cycleDays}
                  onChange={(event) => patchForm({ cycleDays: event.target.value })}
                  className={INPUT_CLS}
                />
              </div>
              <label className="flex items-end gap-2 pb-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={form.loopAfterCycle}
                  onChange={(event) => patchForm({ loopAfterCycle: event.target.checked })}
                  className="h-4 w-4 rounded border-gray-300 text-rose-600 focus:ring-rose-400"
                />
                {t('checkInLoopAfterCycle')}
              </label>
            </div>

            <div className="space-y-3 border-t pt-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-gray-700">{t('checkInRewards')}</h4>
                <button
                  type="button"
                  onClick={addReward}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-100"
                >
                  <FiPlus size={13} aria-hidden />
                  {t('checkInAddReward')}
                </button>
              </div>

              {/* Xem trước chu kỳ: đọc được ngay thứ tự ngày và quà. */}
              <div className="rounded-xl border border-rose-100 bg-rose-50/50 p-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-rose-500">
                  {t('checkInCyclePreview')}
                </p>
                {form.rewards.length === 0 ? (
                  <p className="text-xs text-rose-400">{t('checkInCyclePreviewEmpty')}</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {[...form.rewards]
                      .sort((a, b) => (Number(a.dayIndex) || 0) - (Number(b.dayIndex) || 0))
                      .map((row, index) => (
                        <div
                          key={index}
                          className="flex min-w-[70px] flex-col items-center rounded-lg bg-white px-2 py-1.5 text-center shadow-sm"
                        >
                          <span className="text-[10px] text-gray-400">
                            {t('checkInDayShort')} {row.dayIndex || index + 1}
                          </span>
                          <span className="mt-0.5 max-w-[90px] truncate text-[11px] font-semibold text-gray-700">
                            {row.label || t('checkInRewardUntitled')}
                          </span>
                          <span className="text-[10px] text-rose-500">
                            {t(`rewardType.${row.rewardType}`)}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {form.rewards.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-gray-400">
                  {t('checkInRewardEmpty')}
                </p>
              ) : (
                form.rewards.map((row, index) => {
                  const expanded = expandedRewards.has(index);
                  const isProduct =
                    row.rewardType === 'Product' || row.rewardType === 'Combo';

                  return (
                    <div key={index} className="overflow-hidden rounded-xl border border-gray-200">
                      {/* Preview trước: chỉ đọc thông tin chính. */}
                      <div className="flex items-center gap-3 p-3">
                        <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-full bg-rose-50 text-rose-600">
                          <span className="text-[9px] font-medium leading-none">
                            {t('checkInDayShort')}
                          </span>
                          <span className="text-sm font-bold leading-tight">
                            {row.dayIndex || index + 1}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-gray-800">
                            {row.label || t('checkInRewardUntitled')}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="rounded-full bg-gray-100 px-2 py-0.5 font-medium text-gray-600">
                              {t(`rewardType.${row.rewardType}`)}
                            </span>
                            {row.rewardType === 'Points' && (
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-700">
                                +{row.points || 0} {t('pointsShort')}
                              </span>
                            )}
                            {row.rewardType === 'SpinTicket' && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 font-medium text-sky-700">
                                <FiTag size={10} aria-hidden />
                                +{row.spinTickets || 0} {t('ticketsShort')}
                              </span>
                            )}
                            {row.rewardType === 'Voucher' && (
                              <span
                                className={`rounded-full px-2 py-0.5 font-medium ${
                                  row.voucherTemplateId
                                    ? 'bg-green-50 text-green-700'
                                    : 'bg-red-50 text-red-600'
                                }`}
                              >
                                {row.voucherTemplateId
                                  ? t('checkInVoucherSelected')
                                  : t('checkInVoucherMissing')}
                              </span>
                            )}
                            {isProduct && (
                              <span
                                className={`rounded-full px-2 py-0.5 font-medium ${
                                  row.productId
                                    ? 'bg-green-50 text-green-700'
                                    : 'bg-red-50 text-red-600'
                                }`}
                              >
                                {row.productId
                                  ? t('checkInProductSelected', { count: row.quantity })
                                  : t('checkInProductMissing')}
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleRewardDetails(index)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-gray-200 px-2 py-1.5 text-[11px] font-semibold text-gray-600 transition-colors hover:bg-gray-50"
                        >
                          {expanded ? <FiChevronUp size={12} /> : <FiChevronDown size={12} />}
                          {expanded ? t('hideDetails') : t('details')}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeReward(index)}
                          className="rounded-lg p-1.5 text-red-500 transition-colors hover:bg-red-50"
                          title={t('checkInRemoveReward')}
                          aria-label={t('checkInRemoveReward')}
                        >
                          <FiTrash2 size={14} aria-hidden />
                        </button>
                      </div>

                      {/* Chi tiết: chỉ hiện field cần thiết theo loại quà. */}
                      {expanded && (
                        <div className="grid grid-cols-2 gap-2 border-t border-gray-100 bg-gray-50/60 p-3 md:grid-cols-4">
                          <label className="text-[11px] font-medium text-gray-500">
                            {t('checkInRewardDay')}
                            <input
                              type="number"
                              min={1}
                              value={row.dayIndex}
                              onChange={(event) =>
                                updateReward(index, { dayIndex: event.target.value })
                              }
                              className={INPUT_CLS}
                            />
                          </label>
                          <label className="col-span-2 text-[11px] font-medium text-gray-500 md:col-span-1">
                            {t('checkInRewardLabel')}
                            <input
                              value={row.label}
                              onChange={(event) =>
                                updateReward(index, { label: event.target.value })
                              }
                              className={INPUT_CLS}
                            />
                          </label>
                          <label className="text-[11px] font-medium text-gray-500">
                            {t('checkInRewardType')}
                            <select
                              value={row.rewardType}
                              onChange={(event) =>
                                updateReward(index, {
                                  rewardType: event.target.value as RewardType,
                                })
                              }
                              className={INPUT_CLS}
                            >
                              {REWARD_TYPES.map((type) => (
                                <option key={type} value={type}>
                                  {t(`rewardType.${type}`)}
                                </option>
                              ))}
                            </select>
                          </label>

                          {row.rewardType === 'Points' && (
                            <label className="text-[11px] font-medium text-gray-500">
                              {t('checkInRewardPoints')}
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={row.points}
                                onChange={(event) =>
                                  updateReward(index, { points: event.target.value })
                                }
                                className={INPUT_CLS}
                              />
                            </label>
                          )}

                          {row.rewardType === 'SpinTicket' && (
                            <label className="text-[11px] font-medium text-gray-500">
                              {t('checkInRewardSpinTickets')}
                              <input
                                type="number"
                                min={0}
                                value={row.spinTickets}
                                onChange={(event) =>
                                  updateReward(index, { spinTickets: event.target.value })
                                }
                                className={INPUT_CLS}
                              />
                            </label>
                          )}

                          {row.rewardType === 'Voucher' && (
                            <label className="col-span-2 text-[11px] font-medium text-gray-500 md:col-span-3">
                              {t('checkInRewardVoucherTemplate')}
                              <select
                                value={row.voucherTemplateId}
                                onChange={(event) =>
                                  updateReward(index, { voucherTemplateId: event.target.value })
                                }
                                className={INPUT_CLS}
                              >
                                <option value="">{t('checkInRewardSelectVoucher')}</option>
                                {voucherTemplates.map((template) => (
                                  <option key={template.id} value={template.id}>
                                    {template.name} ·{' '}
                                    {template.discountType === 'Percentage'
                                      ? `${template.discountValue}%`
                                      : formatPrice(template.discountValue)}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}

                          {isProduct && (
                            <>
                              <label className="col-span-2 text-[11px] font-medium text-gray-500 md:col-span-3">
                                {t('checkInRewardProduct')}
                                <ProductSelect
                                  value={row.productId}
                                  onChange={(value) => updateReward(index, { productId: value })}
                                  className={INPUT_CLS}
                                />
                              </label>
                              <label className="text-[11px] font-medium text-gray-500">
                                {t('checkInRewardQuantity')}
                                <input
                                  type="number"
                                  min={1}
                                  value={row.quantity}
                                  onChange={(event) =>
                                    updateReward(index, { quantity: event.target.value })
                                  }
                                  className={INPUT_CLS}
                                />
                              </label>
                            </>
                          )}

                          <div className="col-span-2 text-[11px] font-medium text-gray-500 md:col-span-4">
                            <p>{t('checkInRewardImage')}</p>
                            <ImageUploadField
                              label={null}
                              currentUrl={row.imageUrl}
                              onUploaded={(url) => updateReward(index, { imageUrl: url ?? '' })}
                              uploadFn={imageService.uploadLoyaltyImage}
                            />
                          </div>

                          <p className="col-span-full text-[11px] text-gray-400">
                            {t('checkInRewardTypeHint')}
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
