import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FiPlus, FiTrash2 } from 'react-icons/fi';
import { ProductSelect } from '../../components/admin/ProductSelect';
import ImageUploadField from '../../components/common/ImageUploadField';
import {
  AdminDataTable,
  AdminFormDrawer,
  AdminPageLayout,
  AdminRowActions,
  AdminSelect,
  useAdminConfirm,
  type AdminTableColumn,
} from '../../components/admin/ui';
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
  'h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition-colors placeholder:text-gray-400 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30';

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

export default function AdminCheckInProgramPage() {
  const { t } = useTranslation(['admin', 'common']);
  const { confirm, confirmDialog } = useAdminConfirm();
  const [dirty, setDirty] = useState(false);
  const markDirty = () => setDirty(true);
  const resetDirty = () => setDirty(false);

  const [programs, setPrograms] = useState<CheckInProgramDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<CheckInForm | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [voucherTemplates, setVoucherTemplates] = useState<VoucherTemplateDto[]>([]);
  const [selectedRewardIndex, setSelectedRewardIndex] = useState(0);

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

  const openCreate = () => {
    resetDirty();
    setEditingId(null);
    setForm(emptyForm());
  };

  const openEdit = (program: CheckInProgramDto) => {
    resetDirty();
    setEditingId(program.id);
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

  const handleSubmit = async (event?: React.FormEvent) => {
    event?.preventDefault();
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

  const handleToggle = (program: CheckInProgramDto) => {
    confirm({
      title: t('checkInToggleTitle'),
      message: t('checkInToggleMessage', { name: program.name }),
      variant: 'warning',
      confirmLabel: program.isActive ? t('deactivate') : t('activate'),
      cancelLabel: t('common:cancel'),
      onConfirm: async () => {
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
      },
    });
  };

  const handleDelete = (program: CheckInProgramDto) => {
    confirm({
      title: t('checkInDeleteTitle'),
      message: t('checkInDeleteMessage', { name: program.name }),
      variant: 'danger',
      confirmLabel: t('common:delete'),
      cancelLabel: t('common:cancel'),
      onConfirm: async () => {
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
      },
    });
  };

  const getProgramStatus = (program: CheckInProgramDto) => {
    if (!program.isActive) {
      return { label: t('programStatusPaused'), cls: 'bg-gray-100 text-gray-600' };
    }
    const now = Date.now();
    const start = new Date(program.startAt).getTime();
    const end = new Date(program.endAt).getTime();
    if (now < start) {
      return { label: t('programStatusUpcoming'), cls: 'bg-blue-100 text-blue-700' };
    }
    if (now > end) {
      return { label: t('programStatusEnded'), cls: 'bg-gray-100 text-gray-600' };
    }
    return { label: t('programStatusActive'), cls: 'bg-green-100 text-green-700' };
  };

  const programColumns: AdminTableColumn<CheckInProgramDto>[] = [
    {
      key: 'name',
      header: t('checkInName'),
      filterType: 'text',
      filterValue: (program) => program.name,
      render: (program) => (
        <div className="min-w-[220px]">
          <p className="font-semibold text-gray-800">{program.name}</p>
          {program.description && (
            <p className="mt-0.5 max-w-xs truncate text-xs text-gray-400">
              {program.description}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: t('status'),
      filterType: 'select',
      filterOptions: [
        { value: 'true', label: t('active') },
        { value: 'false', label: t('inactive') },
      ],
      filterValue: (program) => String(program.isActive),
      render: (program) => {
        const status = getProgramStatus(program);
        return (
          <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${status.cls}`}>
            {status.label}
          </span>
        );
      },
    },
    {
      key: 'time',
      header: t('campaignTime'),
      render: (program) => (
        <span className="whitespace-nowrap text-xs text-gray-500">
          {formatDateTime(program.startAt)} → {formatDateTime(program.endAt)}
        </span>
      ),
    },
    {
      key: 'cycle',
      header: t('checkInCycleDays'),
      render: (program) => (
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-600">
          {t('checkInCycleDaysShort', { count: program.cycleDays })}
        </span>
      ),
    },
    {
      key: 'rewards',
      header: t('checkInRewards'),
      render: (program) => (
        <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
          {t('checkInRewardCount', { count: program.rewards.length })}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('actions'),
      align: 'right',
      headerClassName: 'text-right',
      render: (program) => (
        <AdminRowActions
          actions={[
            {
              label: t('edit'),
              onClick: () => openEdit(program),
              variant: 'edit',
            },
            {
              label: program.isActive ? t('deactivate') : t('activate'),
              onClick: () => handleToggle(program),
              disabled: actionId === program.id,
              variant: program.isActive ? 'delete' : 'view',
            },
            {
              label: t('delete'),
              onClick: () => handleDelete(program),
              disabled: actionId === program.id,
              variant: 'delete',
            },
          ]}
        />
      ),
    },
  ];

  const rewardIsValid = (row: RewardRow) => {
    if (row.rewardType === 'Points') return Number(row.points) > 0;
    if (row.rewardType === 'SpinTicket') return Number(row.spinTickets) > 0;
    if (row.rewardType === 'Voucher') return Boolean(row.voucherTemplateId);
    if (row.rewardType === 'Product' || row.rewardType === 'Combo') {
      return Boolean(row.productId) && Number(row.quantity) > 0;
    }
    return true;
  };

  const copyPreviousReward = (index: number) => {
    if (index <= 0 || !form) return;
    const previous = form.rewards[index - 1];
    const current = form.rewards[index];
    if (!previous || !current) return;
    markDirty();
    setForm({
      ...form,
      rewards: form.rewards.map((row, rowIndex) =>
        rowIndex === index ? { ...previous, dayIndex: current.dayIndex } : row,
      ),
    });
  };

  const applyRewardToAll = (index: number) => {
    if (!form) return;
    const source = form.rewards[index];
    if (!source) return;
    markDirty();
    setForm({
      ...form,
      rewards: form.rewards.map((row) => ({ ...source, dayIndex: row.dayIndex })),
    });
  };

  return (
    <AdminPageLayout
      title={t('checkInTitle')}
      onRefresh={() => void load()}
      actions={
        <button
          onClick={openCreate}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
        >
          <FiPlus size={15} aria-hidden />
          {t('checkInCreate')}
        </button>
      }
    >
      <p className="mb-4 text-sm text-gray-500">{t('checkInSubtitle')}</p>

      <AdminDataTable
        columns={programColumns}
        data={programs}
        getRowId={(program) => program.id}
        isLoading={loading}
        emptyState={{ title: t('checkInEmpty') }}
      />

      <AdminFormDrawer
        open={form !== null}
        onClose={closeForm}
        onSubmit={handleSubmit}
        title={editingId ? t('checkInEditTitle') : t('checkInCreate')}
        saving={saving}
        submitLabel={t('save')}
        cancelLabel={t('common:cancel')}
        isDirty={dirty}
        widthClass="max-w-3xl"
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
                  {t('checkInMissPolicyLabel')}
                </label>
                <AdminSelect
                  options={MISS_POLICIES.map((policy) => ({
                    value: policy,
                    label: t(`checkInMissPolicy.${policy}`),
                  }))}
                  value={form.missPolicy}
                  onChange={(value) =>
                    patchForm({ missPolicy: (value ?? 'KeepStreak') as CheckInMissPolicy })
                  }
                  searchable={false}
                />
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

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7">
                {form.rewards.map((row, index) => {
                  const selected = selectedRewardIndex === index;
                  const valid = rewardIsValid(row);
                  return (
                    <button
                      key={index}
                      type="button"
                      onClick={() => setSelectedRewardIndex(index)}
                      className={`flex flex-col items-center rounded-xl border px-2 py-2 text-center transition-colors ${
                        selected
                          ? 'border-rose-300 bg-rose-50'
                          : 'border-gray-200 bg-white hover:border-rose-200'
                      }`}
                    >
                      <span className="text-[10px] font-medium text-gray-400">
                        {t('checkInDayShort')} {row.dayIndex || index + 1}
                      </span>
                      <span className="mt-1 max-w-[92px] truncate text-[11px] font-semibold text-gray-700">
                        {row.label || t('checkInRewardUntitled')}
                      </span>
                      <span className="mt-0.5 text-[10px] text-rose-500">
                        {t(`rewardType.${row.rewardType}`)}
                      </span>
                      <span
                        className={`mt-1 inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-medium ${
                          valid
                            ? 'bg-green-50 text-green-600'
                            : 'bg-amber-50 text-amber-600'
                        }`}
                      >
                        {valid ? t('checkInVoucherSelected') : t('checkInVoucherMissing')}
                      </span>
                    </button>
                  );
                })}
              </div>

              {form.rewards.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-gray-400">
                  {t('checkInRewardEmpty')}
                </p>
              ) : (
                (() => {
                  const index = Math.min(selectedRewardIndex, form.rewards.length - 1);
                  const row = form.rewards[index];
                  if (!row) return null;
                  const isProduct =
                    row.rewardType === 'Product' || row.rewardType === 'Combo';

                  return (
                    <div className="rounded-xl border border-gray-200 bg-white p-3">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-full bg-rose-50 text-rose-600">
                            <span className="text-[9px] font-medium leading-none">
                              {t('checkInDayShort')}
                            </span>
                            <span className="text-sm font-bold leading-tight">
                              {row.dayIndex || index + 1}
                            </span>
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-gray-800">
                              {row.label || t('checkInRewardUntitled')}
                            </p>
                            <p className="text-[11px] text-gray-400">
                              {t(`rewardType.${row.rewardType}`)}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {index > 0 && (
                            <button
                              type="button"
                              onClick={() => copyPreviousReward(index)}
                              className="rounded-lg border border-gray-200 px-2 py-1 text-[11px] font-medium text-gray-600 hover:bg-gray-50"
                            >
                              {t('checkInCopyPrevious')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => applyRewardToAll(index)}
                            className="rounded-lg border border-rose-200 px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                          >
                            {t('checkInApplyToAll')}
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
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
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
                        <label className="text-[11px] font-medium text-gray-500">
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
                          <AdminSelect
                            options={REWARD_TYPES.map((type) => ({
                              value: type,
                              label: t(`rewardType.${type}`),
                            }))}
                            value={row.rewardType}
                            onChange={(value) =>
                              updateReward(index, {
                                rewardType: (value ?? 'Points') as RewardType,
                              })
                            }
                            searchable={false}
                          />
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
                          <label className="col-span-full text-[11px] font-medium text-gray-500 sm:col-span-2">
                            {t('checkInRewardVoucherTemplate')}
                            <AdminSelect
                              options={voucherTemplates.map((template) => ({
                                value: template.id,
                                label: `${template.name} · ${
                                  template.discountType === 'Percentage'
                                    ? `${template.discountValue}%`
                                    : formatPrice(template.discountValue)
                                }`,
                              }))}
                              value={row.voucherTemplateId || null}
                              onChange={(value) =>
                                updateReward(index, { voucherTemplateId: value ?? '' })
                              }
                              placeholder={t('checkInRewardSelectVoucher')}
                              clearable
                            />
                          </label>
                        )}

                        {isProduct && (
                          <>
                            <label className="col-span-full text-[11px] font-medium text-gray-500 sm:col-span-2">
                              {t('checkInRewardProduct')}
                              <ProductSelect
                                value={row.productId}
                                onChange={(value) => updateReward(index, { productId: value })}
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

                        <div className="col-span-full text-[11px] font-medium text-gray-500">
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
                    </div>
                  );
                })()
              )}
            </div>
          </div>
        )}
      </AdminFormDrawer>

      {confirmDialog}
    </AdminPageLayout>
  );
}
