import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  FiChevronDown,
  FiChevronUp,
  FiEdit2,
  FiPlus,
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
import type { SpinProgramPayload } from '../../services/adminLoyaltyService';
import type { SpinPrizeType, SpinProgramDto, VoucherTemplateDto } from '../../types/loyalty';
import { formatDateTime, formatPrice } from '../../utils/formatters';
import { getApiError } from '../../utils/errorHandler';

const INPUT_CLS =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-200';

const PRIZE_TYPES: SpinPrizeType[] = ['None', 'Voucher', 'Product', 'Points', 'SpinTicket'];
const PRIZE_COLORS = ['#fb7185', '#f59e0b', '#34d399', '#60a5fa', '#a78bfa', '#f472b6', '#facc15', '#2dd4bf'];

interface PrizeRow {
  label: string;
  prizeType: SpinPrizeType;
  weight: string;
  remainingQuantity: string;
  points: string;
  spinTickets: string;
  voucherTemplateId: string;
  productId: string;
  imageUrl: string;
  color: string;
  sortOrder: string;
}

interface SpinForm {
  name: string;
  headerTitle: string;
  headerSubtitle: string;
  bannerImageUrl: string;
  startAt: string;
  endAt: string;
  pointsPerTicket: string;
  maxTicketsPerDayFromPoints: string;
  dailySpinLimit: string;
  prizes: PrizeRow[];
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

function emptyPrize(sortOrder: number): PrizeRow {
  return {
    label: '',
    prizeType: 'Points',
    weight: '1',
    remainingQuantity: '',
    points: '0',
    spinTickets: '0',
    voucherTemplateId: '',
    productId: '',
    imageUrl: '',
    color: '',
    sortOrder: String(sortOrder),
  };
}

function emptyForm(): SpinForm {
  return {
    name: '',
    headerTitle: '',
    headerSubtitle: '',
    bannerImageUrl: '',
    startAt: defaultTime(0),
    endAt: defaultTime(7),
    pointsPerTicket: '10',
    maxTicketsPerDayFromPoints: '0',
    dailySpinLimit: '0',
    prizes: [emptyPrize(0)],
  };
}

export default function AdminSpinProgramPage() {
  const { t } = useTranslation(['admin', 'common']);
  const { confirm, ConfirmDialog } = useConfirm();
  const { markDirty, resetDirty, guardClose } = useUnsavedChangesGuard(confirm);

  const [programs, setPrograms] = useState<SpinProgramDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<SpinForm | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [voucherTemplates, setVoucherTemplates] = useState<VoucherTemplateDto[]>([]);
  const [expandedPrizes, setExpandedPrizes] = useState<Set<number>>(new Set());

  const load = async () => {
    setLoading(true);
    try {
      const [programList, templates] = await Promise.all([
        adminLoyaltyService.getSpinPrograms(),
        adminLoyaltyService.getVoucherTemplates(),
      ]);
      setPrograms(programList);
      setVoucherTemplates(templates);
    } catch (err) {
      toast.error(getApiError(err, t('spinLoadFailed')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const patchForm = (patch: Partial<SpinForm>) => {
    markDirty();
    setForm((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const updatePrize = (index: number, patch: Partial<PrizeRow>) => {
    markDirty();
    setForm((prev) =>
      prev
        ? {
            ...prev,
            prizes: prev.prizes.map((row, rowIndex) =>
              rowIndex === index ? { ...row, ...patch } : row,
            ),
          }
        : prev,
    );
  };

  const addPrize = () => {
    markDirty();
    setForm((prev) =>
      prev ? { ...prev, prizes: [...prev.prizes, emptyPrize(prev.prizes.length)] } : prev,
    );
  };

  const removePrize = (index: number) => {
    markDirty();
    setForm((prev) =>
      prev ? { ...prev, prizes: prev.prizes.filter((_, rowIndex) => rowIndex !== index) } : prev,
    );
  };

  const togglePrizeDetails = (index: number) =>
    setExpandedPrizes((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  const openCreate = () => {
    resetDirty();
    setEditingId(null);
    setExpandedPrizes(new Set([0]));
    setForm(emptyForm());
  };

  const openEdit = (program: SpinProgramDto) => {
    resetDirty();
    setEditingId(program.id);
    setExpandedPrizes(new Set());
    setForm({
      name: program.name,
      headerTitle: program.headerTitle,
      headerSubtitle: program.headerSubtitle ?? '',
      bannerImageUrl: program.bannerImageUrl ?? '',
      startAt: toInputValue(program.startAt),
      endAt: toInputValue(program.endAt),
      pointsPerTicket: String(program.pointsPerTicket),
      maxTicketsPerDayFromPoints: String(program.maxTicketsPerDayFromPoints),
      dailySpinLimit: String(program.dailySpinLimit),
      prizes: program.prizes.map((prize) => ({
        label: prize.label,
        prizeType: prize.prizeType,
        weight: String(prize.weight),
        remainingQuantity:
          prize.remainingQuantity === null || prize.remainingQuantity === undefined
            ? ''
            : String(prize.remainingQuantity),
        points: String(prize.points),
        spinTickets: String(prize.spinTickets),
        voucherTemplateId: prize.voucherTemplateId ?? '',
        productId: prize.productId ?? '',
        imageUrl: prize.imageUrl ?? '',
        color: prize.color ?? '',
        sortOrder: String(prize.sortOrder),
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
    const headerTitle = form.headerTitle.trim();
    if (!name) {
      toast.error(t('spinNameRequired'));
      return;
    }
    if (!headerTitle) {
      toast.error(t('spinHeaderRequired'));
      return;
    }
    if (!form.startAt || !form.endAt) {
      toast.error(t('spinTimeRequired'));
      return;
    }
    if (form.endAt <= form.startAt) {
      toast.error(t('spinTimeInvalid'));
      return;
    }

    const pointsPerTicket = Number(form.pointsPerTicket);
    if (!Number.isInteger(pointsPerTicket) || pointsPerTicket < 1) {
      toast.error(t('spinPointsPerTicketInvalid'));
      return;
    }
    const maxTicketsPerDayFromPoints = Number(form.maxTicketsPerDayFromPoints);
    const dailySpinLimit = Number(form.dailySpinLimit);
    if (
      !Number.isInteger(maxTicketsPerDayFromPoints) ||
      maxTicketsPerDayFromPoints < 0 ||
      !Number.isInteger(dailySpinLimit) ||
      dailySpinLimit < 0
    ) {
      toast.error(t('spinLimitInvalid'));
      return;
    }

    for (const [index, row] of form.prizes.entries()) {
      const position = index + 1;
      const weight = Number(row.weight);
      const points = Number(row.points);
      const spinTickets = Number(row.spinTickets);
      const sortOrder = Number(row.sortOrder);
      const remaining =
        row.remainingQuantity.trim() === '' ? null : Number(row.remainingQuantity);

      if (!row.label.trim()) {
        toast.error(t('spinPrizeLabelRequired', { index: position }));
        return;
      }
      if (!Number.isInteger(weight) || weight < 1) {
        toast.error(t('spinPrizeWeightInvalid', { index: position }));
        return;
      }
      if (
        !Number.isFinite(points) ||
        points < 0 ||
        !Number.isFinite(spinTickets) ||
        spinTickets < 0 ||
        !Number.isInteger(sortOrder) ||
        sortOrder < 0 ||
        (remaining !== null && (!Number.isInteger(remaining) || remaining < 0))
      ) {
        toast.error(t('spinPrizeNumberInvalid', { index: position }));
        return;
      }
      if (row.prizeType === 'Voucher') {
        if (!row.voucherTemplateId.trim()) {
          toast.error(t('spinPrizeVoucherRequired', { index: position }));
          return;
        }
        if (!isGuid(row.voucherTemplateId)) {
          toast.error(t('spinPrizeVoucherInvalid', { index: position }));
          return;
        }
      }
      if (row.prizeType === 'Product') {
        if (!row.productId.trim()) {
          toast.error(t('spinPrizeProductRequired', { index: position }));
          return;
        }
        if (!isGuid(row.productId)) {
          toast.error(t('spinPrizeProductInvalid', { index: position }));
          return;
        }
      }
    }

    const payload: SpinProgramPayload = {
      name,
      headerTitle,
      headerSubtitle: nullableText(form.headerSubtitle),
      bannerImageUrl: nullableText(form.bannerImageUrl),
      startAt: toApiValue(form.startAt),
      endAt: toApiValue(form.endAt),
      pointsPerTicket,
      maxTicketsPerDayFromPoints,
      dailySpinLimit,
      prizes: form.prizes.map((row) => ({
        label: row.label.trim(),
        prizeType: row.prizeType,
        weight: Number(row.weight),
        remainingQuantity:
          row.remainingQuantity.trim() === '' ? null : Number(row.remainingQuantity),
        // Chỉ gửi giá trị của loại giải đang chọn; field khác luôn về mặc định.
        points: row.prizeType === 'Points' ? Number(row.points) : 0,
        spinTickets: row.prizeType === 'SpinTicket' ? Number(row.spinTickets) : 0,
        voucherTemplateId:
          row.prizeType === 'Voucher' ? nullableText(row.voucherTemplateId) : null,
        productId: row.prizeType === 'Product' ? nullableText(row.productId) : null,
        imageUrl: nullableText(row.imageUrl),
        color: nullableText(row.color),
        sortOrder: Number(row.sortOrder),
      })),
    };

    setSaving(true);
    try {
      if (editingId) {
        await adminLoyaltyService.updateSpinProgram(editingId, payload);
        toast.success(t('spinUpdated'));
      } else {
        await adminLoyaltyService.createSpinProgram(payload);
        toast.success(t('spinCreated'));
      }
      setForm(null);
      setEditingId(null);
      await load();
    } catch (err) {
      toast.error(getApiError(err, t('spinSaveFailed')));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (program: SpinProgramDto) => {
    const ok = await confirm({
      title: t('spinToggleTitle'),
      message: t('spinToggleMessage', { name: program.name }),
      variant: 'warning',
      confirmLabel: program.isActive ? t('deactivate') : t('activate'),
      cancelLabel: t('common:cancel'),
    });
    if (!ok) return;

    setActionId(program.id);
    try {
      await adminLoyaltyService.setSpinProgramActive(program.id, !program.isActive);
      toast.success(t('spinToggled'));
      await load();
    } catch (err) {
      toast.error(getApiError(err, t('spinToggleFailed')));
    } finally {
      setActionId(null);
    }
  };

  const handleDelete = async (program: SpinProgramDto) => {
    const ok = await confirm({
      title: t('spinDeleteTitle'),
      message: t('spinDeleteMessage', { name: program.name }),
      variant: 'danger',
      confirmLabel: t('common:delete'),
      cancelLabel: t('common:cancel'),
    });
    if (!ok) return;

    setActionId(program.id);
    try {
      await adminLoyaltyService.deleteSpinProgram(program.id);
      toast.success(t('spinDeleted'));
      await load();
    } catch (err) {
      toast.error(getApiError(err, t('spinDeleteFailed')));
    } finally {
      setActionId(null);
    }
  };

  const totalPrizeWeight = form
    ? form.prizes.reduce((sum, row) => sum + Math.max(0, Number(row.weight) || 0), 0)
    : 0;

  const prizeProbability = (row: PrizeRow) => {
    const weight = Math.max(0, Number(row.weight) || 0);
    return totalPrizeWeight > 0 ? (weight / totalPrizeWeight) * 100 : 0;
  };

  return (
    <AdminLayout title={t('spinTitle')}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-500">{t('spinSubtitle')}</p>
        <button
          onClick={openCreate}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
        >
          <FiPlus size={15} aria-hidden />
          {t('spinCreate')}
        </button>
      </div>

      {loading ? (
        <PageLoading label={t('common:loading')} />
      ) : programs.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-white py-14 text-center text-sm text-gray-400">
          {t('spinEmpty')}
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
                  <p className="mt-1 text-xs font-medium text-gray-600">{program.headerTitle}</p>
                  {program.headerSubtitle && (
                    <p className="text-xs text-gray-500">{program.headerSubtitle}</p>
                  )}
                  <p className="mt-1 text-xs text-gray-500">
                    {formatDateTime(program.startAt)} → {formatDateTime(program.endAt)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-gray-500">
                    <span className="rounded-full bg-gray-100 px-2 py-0.5">
                      {t('spinPrizeCount', { count: program.prizes.length })}
                    </span>
                    <span className="rounded-full bg-gray-100 px-2 py-0.5">
                      {t('spinPointsPerTicketShort', { count: program.pointsPerTicket })}
                    </span>
                    <span className="rounded-full bg-gray-100 px-2 py-0.5">
                      {t('spinDailyLimitShort', { count: program.dailySpinLimit })}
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
        title={editingId ? t('spinEditTitle') : t('spinCreate')}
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
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('spinName')}
                </label>
                <input
                  value={form.name}
                  onChange={(event) => patchForm({ name: event.target.value })}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('spinHeaderTitle')}
                </label>
                <input
                  value={form.headerTitle}
                  onChange={(event) => patchForm({ headerTitle: event.target.value })}
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('spinHeaderSubtitle')}
                </label>
                <input
                  value={form.headerSubtitle}
                  onChange={(event) => patchForm({ headerSubtitle: event.target.value })}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <p className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('spinBannerImageUrl')}
                </p>
                <ImageUploadField
                  key={editingId ?? 'create'}
                  label={null}
                  currentUrl={form.bannerImageUrl}
                  onUploaded={(url) => patchForm({ bannerImageUrl: url ?? '' })}
                  uploadFn={imageService.uploadLoyaltyImage}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('spinStartAt')}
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
                  {t('spinEndAt')}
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
                  {t('spinPointsPerTicket')}
                </label>
                <input
                  type="number"
                  min={1}
                  value={form.pointsPerTicket}
                  onChange={(event) => patchForm({ pointsPerTicket: event.target.value })}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('spinMaxTicketsPerDay')}
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.maxTicketsPerDayFromPoints}
                  onChange={(event) =>
                    patchForm({ maxTicketsPerDayFromPoints: event.target.value })
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('spinDailySpinLimit')}
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.dailySpinLimit}
                  onChange={(event) => patchForm({ dailySpinLimit: event.target.value })}
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div className="space-y-3 border-t pt-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-gray-700">{t('spinPrizes')}</h4>
                <button
                  type="button"
                  onClick={addPrize}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-100"
                >
                  <FiPlus size={13} aria-hidden />
                  {t('spinAddPrize')}
                </button>
              </div>

              {/* Xem trước tỷ lệ trúng theo trọng số */}
              <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-amber-600">
                  {t('spinOddsPreview')}
                </p>
                {form.prizes.length === 0 ? (
                  <p className="text-xs text-amber-500">{t('spinOddsPreviewEmpty')}</p>
                ) : (
                  <>
                    <div className="flex h-3 overflow-hidden rounded-full bg-white">
                      {form.prizes.map((row, index) => (
                        <div
                          key={index}
                          style={{
                            width: `${prizeProbability(row)}%`,
                            backgroundColor: row.color || PRIZE_COLORS[index % PRIZE_COLORS.length],
                          }}
                          title={`${row.label || t('spinPrizeUntitled')}: ${prizeProbability(row).toFixed(1)}%`}
                        />
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                      {form.prizes.map((row, index) => (
                        <span
                          key={index}
                          className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-gray-600"
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{
                              backgroundColor: row.color || PRIZE_COLORS[index % PRIZE_COLORS.length],
                            }}
                          />
                          {row.label || t('spinPrizeUntitled')} · {prizeProbability(row).toFixed(1)}%
                        </span>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {form.prizes.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-gray-400">
                  {t('spinPrizeEmpty')}
                </p>
              ) : (
                form.prizes.map((row, index) => {
                  const expanded = expandedPrizes.has(index);
                  const probability = prizeProbability(row);
                  const color = row.color || PRIZE_COLORS[index % PRIZE_COLORS.length];

                  return (
                    <div key={index} className="overflow-hidden rounded-xl border border-gray-200">
                      {/* Preview trước: loại giải, tỷ lệ, tồn kho. */}
                      <div className="flex items-center gap-3 p-3">
                        <span
                          className="h-9 w-9 shrink-0 rounded-full shadow-inner"
                          style={{ backgroundColor: color }}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-gray-800">
                            {row.label || t('spinPrizeUntitled')}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="rounded-full bg-gray-100 px-2 py-0.5 font-medium text-gray-600">
                              {t(`rewardType.${row.prizeType}`)}
                            </span>
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-700">
                              {probability.toFixed(1)}%
                            </span>
                            {row.prizeType === 'Points' && (
                              <span className="rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
                                +{row.points || 0} {t('pointsShort')}
                              </span>
                            )}
                            {row.prizeType === 'SpinTicket' && (
                              <span className="rounded-full bg-sky-50 px-2 py-0.5 font-medium text-sky-700">
                                +{row.spinTickets || 0} {t('ticketsShort')}
                              </span>
                            )}
                            {row.prizeType === 'Voucher' && (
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
                            {row.prizeType === 'Product' && (
                              <span
                                className={`rounded-full px-2 py-0.5 font-medium ${
                                  row.productId
                                    ? 'bg-green-50 text-green-700'
                                    : 'bg-red-50 text-red-600'
                                }`}
                              >
                                {row.productId
                                  ? t('spinProductSelected')
                                  : t('checkInProductMissing')}
                              </span>
                            )}
                            {row.remainingQuantity !== '' && (
                              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-500">
                                {t('spinStockShort', { count: row.remainingQuantity })}
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => togglePrizeDetails(index)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-gray-200 px-2 py-1.5 text-[11px] font-semibold text-gray-600 transition-colors hover:bg-gray-50"
                        >
                          {expanded ? <FiChevronUp size={12} /> : <FiChevronDown size={12} />}
                          {expanded ? t('hideDetails') : t('details')}
                        </button>
                        <button
                          type="button"
                          onClick={() => removePrize(index)}
                          className="rounded-lg p-1.5 text-red-500 transition-colors hover:bg-red-50"
                          title={t('spinRemovePrize')}
                          aria-label={t('spinRemovePrize')}
                        >
                          <FiTrash2 size={14} aria-hidden />
                        </button>
                      </div>

                      {/* Chi tiết: field đổi theo loại giải. */}
                      {expanded && (
                        <div className="grid grid-cols-2 gap-2 border-t border-gray-100 bg-gray-50/60 p-3 md:grid-cols-4">
                          <label className="col-span-2 text-[11px] font-medium text-gray-500">
                            {t('spinPrizeLabel')}
                            <input
                              value={row.label}
                              onChange={(event) =>
                                updatePrize(index, { label: event.target.value })
                              }
                              className={INPUT_CLS}
                            />
                          </label>
                          <label className="text-[11px] font-medium text-gray-500">
                            {t('spinPrizeType')}
                            <select
                              value={row.prizeType}
                              onChange={(event) =>
                                updatePrize(index, {
                                  prizeType: event.target.value as SpinPrizeType,
                                })
                              }
                              className={INPUT_CLS}
                            >
                              {PRIZE_TYPES.map((type) => (
                                <option key={type} value={type}>
                                  {t(`rewardType.${type}`)}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="text-[11px] font-medium text-gray-500">
                            {t('spinPrizeWeight')}
                            <input
                              type="number"
                              min={1}
                              value={row.weight}
                              onChange={(event) =>
                                updatePrize(index, { weight: event.target.value })
                              }
                              className={INPUT_CLS}
                            />
                          </label>
                          <label className="text-[11px] font-medium text-gray-500">
                            {t('spinPrizeRemaining')}
                            <input
                              type="number"
                              min={0}
                              value={row.remainingQuantity}
                              onChange={(event) =>
                                updatePrize(index, { remainingQuantity: event.target.value })
                              }
                              className={INPUT_CLS}
                            />
                          </label>
                          <label className="text-[11px] font-medium text-gray-500">
                            {t('spinPrizeSortOrder')}
                            <input
                              type="number"
                              min={0}
                              value={row.sortOrder}
                              onChange={(event) =>
                                updatePrize(index, { sortOrder: event.target.value })
                              }
                              className={INPUT_CLS}
                            />
                          </label>
                          <label className="text-[11px] font-medium text-gray-500">
                            {t('spinPrizeColor')}
                            <input
                              value={row.color}
                              placeholder="#e11d48"
                              onChange={(event) =>
                                updatePrize(index, { color: event.target.value })
                              }
                              className={INPUT_CLS}
                            />
                          </label>

                          {row.prizeType === 'Points' && (
                            <label className="text-[11px] font-medium text-gray-500">
                              {t('spinPrizePoints')}
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={row.points}
                                onChange={(event) =>
                                  updatePrize(index, { points: event.target.value })
                                }
                                className={INPUT_CLS}
                              />
                            </label>
                          )}

                          {row.prizeType === 'SpinTicket' && (
                            <label className="text-[11px] font-medium text-gray-500">
                              {t('spinPrizeSpinTickets')}
                              <input
                                type="number"
                                min={0}
                                value={row.spinTickets}
                                onChange={(event) =>
                                  updatePrize(index, { spinTickets: event.target.value })
                                }
                                className={INPUT_CLS}
                              />
                            </label>
                          )}

                          {row.prizeType === 'Voucher' && (
                            <label className="col-span-2 text-[11px] font-medium text-gray-500 md:col-span-3">
                              {t('spinPrizeVoucherTemplate')}
                              <select
                                value={row.voucherTemplateId}
                                onChange={(event) =>
                                  updatePrize(index, {
                                    voucherTemplateId: event.target.value,
                                  })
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

                          {row.prizeType === 'Product' && (
                            <label className="col-span-2 text-[11px] font-medium text-gray-500 md:col-span-3">
                              {t('spinPrizeProduct')}
                              <ProductSelect
                                value={row.productId}
                                onChange={(value) => updatePrize(index, { productId: value })}
                                className={INPUT_CLS}
                              />
                            </label>
                          )}

                          <div className="col-span-2 text-[11px] font-medium text-gray-500 md:col-span-4">
                            <p>{t('spinPrizeImage')}</p>
                            <ImageUploadField
                              label={null}
                              currentUrl={row.imageUrl}
                              onUploaded={(url) => updatePrize(index, { imageUrl: url ?? '' })}
                              uploadFn={imageService.uploadLoyaltyImage}
                            />
                          </div>

                          <p className="col-span-full text-[11px] text-gray-400">
                            {row.prizeType === 'None'
                              ? t('spinPrizeNoneHint')
                              : t('spinPrizeTypeHint')}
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
