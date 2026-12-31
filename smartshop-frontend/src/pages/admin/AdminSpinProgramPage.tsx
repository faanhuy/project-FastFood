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
  type AdminSelectOption,
  type AdminTableColumn,
} from '../../components/admin/ui';
import { adminLoyaltyService } from '../../services/adminLoyaltyService';
import { imageService } from '../../services/imageService';
import type { SpinProgramPayload } from '../../services/adminLoyaltyService';
import type { SpinPrizeType, SpinProgramDto, VoucherTemplateDto } from '../../types/loyalty';
import { formatDateTime, formatPrice } from '../../utils/formatters';
import { getApiError } from '../../utils/errorHandler';

const INPUT_CLS =
  'h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition-colors placeholder:text-gray-400 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30';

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
  const { confirm, confirmDialog } = useAdminConfirm();

  const [programs, setPrograms] = useState<SpinProgramDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<SpinForm | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [voucherTemplates, setVoucherTemplates] = useState<VoucherTemplateDto[]>([]);
  const [dirty, setDirty] = useState(false);
  const [selectedPrizeIndex, setSelectedPrizeIndex] = useState<number>(0);

  const markDirty = () => setDirty(true);
  const resetDirty = () => setDirty(false);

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

  const openCreate = () => {
    resetDirty();
    setEditingId(null);
    setSelectedPrizeIndex(0);
    setForm(emptyForm());
  };

  const openEdit = (program: SpinProgramDto) => {
    resetDirty();
    setEditingId(program.id);
    setSelectedPrizeIndex(0);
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
      resetDirty();
      await load();
    } catch (err) {
      toast.error(getApiError(err, t('spinSaveFailed')));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = (program: SpinProgramDto) => {
    confirm({
      title: t('spinToggleTitle'),
      message: t('spinToggleMessage', { name: program.name }),
      variant: 'warning',
      confirmLabel: program.isActive ? t('deactivate') : t('activate'),
      cancelLabel: t('common:cancel'),
      onConfirm: async () => {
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
      },
    });
  };

  const handleDelete = (program: SpinProgramDto) => {
    confirm({
      title: t('spinDeleteTitle'),
      message: t('spinDeleteMessage', { name: program.name }),
      variant: 'danger',
      confirmLabel: t('common:delete'),
      cancelLabel: t('common:cancel'),
      onConfirm: async () => {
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
      },
    });
  };

  const totalPrizeWeight = form
    ? form.prizes.reduce((sum, row) => sum + Math.max(0, Number(row.weight) || 0), 0)
    : 0;

  const prizeProbability = (row: PrizeRow) => {
    const weight = Math.max(0, Number(row.weight) || 0);
    return totalPrizeWeight > 0 ? (weight / totalPrizeWeight) * 100 : 0;
  };

  const prizeTypeOptions: AdminSelectOption[] = PRIZE_TYPES.map((type) => ({
    value: type,
    label: t(`rewardType.${type}`),
  }));

  const voucherTemplateOptions: AdminSelectOption[] = voucherTemplates.map((template) => ({
    value: template.id,
    label: `${template.name} · ${
      template.discountType === 'Percentage'
        ? `${template.discountValue}%`
        : formatPrice(template.discountValue)
    }`,
  }));

  const getProgramStatus = (program: SpinProgramDto) => {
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

  const programColumns: AdminTableColumn<SpinProgramDto>[] = [
    {
      key: 'name',
      header: t('spinName'),
      filterType: 'text',
      filterValue: (program) => program.name,
      render: (program) => (
        <div className="min-w-[220px]">
          <p className="font-semibold text-gray-800">{program.name}</p>
          <p className="mt-0.5 max-w-xs truncate text-xs text-gray-500">
            {program.headerTitle}
          </p>
          {program.headerSubtitle && (
            <p className="max-w-xs truncate text-[11px] text-gray-400">
              {program.headerSubtitle}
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
      key: 'prizes',
      header: t('spinPrizes'),
      render: (program) => (
        <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
          {t('spinPrizeCount', { count: program.prizes.length })}
        </span>
      ),
    },
    {
      key: 'points',
      header: t('spinPointsPerTicket'),
      align: 'center',
      headerClassName: 'text-center',
      render: (program) => (
        <span className="text-xs text-gray-600">{program.pointsPerTicket}</span>
      ),
    },
    {
      key: 'limit',
      header: t('spinDailySpinLimit'),
      align: 'center',
      headerClassName: 'text-center',
      render: (program) => (
        <span className="text-xs text-gray-600">{program.dailySpinLimit}</span>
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

  const missingPrizeCount = form
    ? form.prizes.filter(
        (row) =>
          (row.prizeType === 'Product' && !row.productId) ||
          (row.prizeType === 'Voucher' && !row.voucherTemplateId) ||
          Number(row.weight) <= 0,
      ).length
    : 0;

  const buildWheelGradient = () => {
    if (!form || form.prizes.length === 0 || totalPrizeWeight <= 0) {
      return 'conic-gradient(#e5e7eb 0% 100%)';
    }
    let cursor = 0;
    const stops = form.prizes.map((row, index) => {
      const start = cursor;
      cursor += prizeProbability(row);
      const color = row.color || PRIZE_COLORS[index % PRIZE_COLORS.length];
      return `${color} ${start.toFixed(2)}% ${cursor.toFixed(2)}%`;
    });
    return `conic-gradient(${stops.join(', ')})`;
  };

  const prizeIsValid = (row: PrizeRow) => {
    if (Number(row.weight) <= 0) return false;
    if (row.prizeType === 'Product') return Boolean(row.productId);
    if (row.prizeType === 'Voucher') return Boolean(row.voucherTemplateId);
    return true;
  };

  const copyPreviousPrize = (index: number) => {
    if (index <= 0 || !form) return;
    const previous = form.prizes[index - 1];
    if (!previous) return;
    markDirty();
    setForm({
      ...form,
      prizes: form.prizes.map((row, rowIndex) =>
        rowIndex === index ? { ...previous, sortOrder: row.sortOrder } : row,
      ),
    });
  };

  const applyPrizeToAll = (index: number) => {
    if (!form) return;
    const source = form.prizes[index];
    if (!source) return;
    markDirty();
    setForm({
      ...form,
      prizes: form.prizes.map((row) => ({ ...source, sortOrder: row.sortOrder })),
    });
  };

  return (
    <AdminPageLayout
      title={t('spinTitle')}
      onRefresh={() => void load()}
      actions={
        <button
          onClick={openCreate}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
        >
          <FiPlus size={15} aria-hidden />
          {t('spinCreate')}
        </button>
      }
    >
      <p className="mb-4 text-sm text-gray-500">{t('spinSubtitle')}</p>

      <AdminDataTable
        columns={programColumns}
        data={programs}
        getRowId={(program) => program.id}
        isLoading={loading}
        emptyState={{ title: t('spinEmpty') }}
      />

      <AdminFormDrawer
        open={form !== null}
        onClose={closeForm}
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
        title={editingId ? t('spinEditTitle') : t('spinCreate')}
        saving={saving}
        isDirty={dirty}
        submitLabel={t('save')}
        cancelLabel={t('common:cancel')}
        widthClass="max-w-6xl"
      >
        {form && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_320px]">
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

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                {form.prizes.map((row, index) => {
                  const selected = selectedPrizeIndex === index;
                  const valid = prizeIsValid(row);
                  const color = row.color || PRIZE_COLORS[index % PRIZE_COLORS.length];
                  return (
                    <button
                      key={index}
                      type="button"
                      onClick={() => setSelectedPrizeIndex(index)}
                      className={`flex flex-col items-center rounded-xl border px-2 py-2 text-center transition-colors ${
                        selected
                          ? 'border-rose-300 bg-rose-50'
                          : 'border-gray-200 bg-white hover:border-rose-200'
                      }`}
                    >
                      <span
                        className="h-7 w-7 rounded-full shadow-inner"
                        style={{ backgroundColor: color }}
                      />
                      <span className="mt-1 max-w-[92px] truncate text-[11px] font-semibold text-gray-700">
                        {row.label || t('spinPrizeUntitled')}
                      </span>
                      <span className="mt-0.5 text-[10px] text-gray-400">
                        {t(`rewardType.${row.prizeType}`)}
                      </span>
                      <span className="mt-1 inline-flex items-center rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-medium text-amber-700">
                        {prizeProbability(row).toFixed(1)}%
                      </span>
                      <span
                        className={`mt-1 inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-medium ${
                          valid
                            ? 'bg-green-50 text-green-600'
                            : 'bg-amber-50 text-amber-600'
                        }`}
                      >
                        {valid ? t('checkInVoucherSelected') : t('spinMissingInfo')}
                      </span>
                    </button>
                  );
                })}
              </div>

              {form.prizes.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-gray-400">
                  {t('spinPrizeEmpty')}
                </p>
              ) : (
                (() => {
                  const index = Math.min(selectedPrizeIndex, form.prizes.length - 1);
                  const row = form.prizes[index];
                  if (!row) return null;
                  const color = row.color || PRIZE_COLORS[index % PRIZE_COLORS.length];

                  return (
                    <div className="rounded-xl border border-gray-200 bg-white p-3">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-9 w-9 shrink-0 rounded-full shadow-inner"
                            style={{ backgroundColor: color }}
                          />
                          <div>
                            <p className="text-sm font-semibold text-gray-800">
                              {row.label || t('spinPrizeUntitled')}
                            </p>
                            <p className="text-[11px] text-gray-400">
                              {t(`rewardType.${row.prizeType}`)} · {prizeProbability(row).toFixed(1)}%
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {index > 0 && (
                            <button
                              type="button"
                              onClick={() => copyPreviousPrize(index)}
                              className="rounded-lg border border-gray-200 px-2 py-1 text-[11px] font-medium text-gray-600 hover:bg-gray-50"
                            >
                              {t('spinCopyPrevious')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => applyPrizeToAll(index)}
                            className="rounded-lg border border-rose-200 px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                          >
                            {t('spinApplyToAll')}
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
                      </div>

                      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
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
                        <div className="text-[11px] font-medium text-gray-500">
                          <p className="mb-1">{t('spinPrizeType')}</p>
                          <AdminSelect
                            options={prizeTypeOptions}
                            value={row.prizeType}
                            onChange={(value) =>
                              updatePrize(index, {
                                prizeType: (value ?? 'None') as SpinPrizeType,
                              })
                            }
                            searchable={false}
                          />
                        </div>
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
                        <div className="col-span-2 text-[11px] font-medium text-gray-500">
                          {t('spinPrizeColor')}
                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            <input
                              type="color"
                              value={/^#[0-9a-fA-F]{6}$/.test(row.color || color) ? (row.color || color) : color}
                              onChange={(event) =>
                                updatePrize(index, { color: event.target.value })
                              }
                              className="h-10 w-12 cursor-pointer rounded-lg border border-gray-300 bg-white p-1"
                            />
                            <input
                              value={row.color}
                              placeholder="#e11d48"
                              onChange={(event) =>
                                updatePrize(index, { color: event.target.value })
                              }
                              className={`${INPUT_CLS} min-w-0 flex-1`}
                            />
                            <div className="flex w-full flex-wrap gap-1">
                              {PRIZE_COLORS.map((paletteColor) => (
                                <button
                                  key={paletteColor}
                                  type="button"
                                  onClick={() => updatePrize(index, { color: paletteColor })}
                                  className="h-5 w-5 rounded-full border border-white shadow"
                                  style={{ backgroundColor: paletteColor }}
                                  aria-label={paletteColor}
                                />
                              ))}
                            </div>
                          </div>
                        </div>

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
                          <div className="col-span-2 text-[11px] font-medium text-gray-500 md:col-span-3">
                            <p className="mb-1">{t('spinPrizeVoucherTemplate')}</p>
                            <AdminSelect
                              options={voucherTemplateOptions}
                              value={row.voucherTemplateId || null}
                              onChange={(value) =>
                                updatePrize(index, { voucherTemplateId: value ?? '' })
                              }
                              placeholder={t('checkInRewardSelectVoucher')}
                              clearable
                            />
                          </div>
                        )}

                        {row.prizeType === 'Product' && (
                          <label className="col-span-2 text-[11px] font-medium text-gray-500 md:col-span-3">
                            {t('spinPrizeProduct')}
                            <ProductSelect
                              value={row.productId}
                              onChange={(value) => updatePrize(index, { productId: value })}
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
                    </div>
                  );
                })()
              )}
            </div>
            </div>

            <div className="space-y-4">
              <div className="sticky top-0 rounded-2xl border border-rose-100 bg-rose-50/40 p-4">
                <h4 className="mb-3 text-sm font-semibold text-gray-800">
                  {t('spinLivePreview')}
                </h4>
                <div className="mx-auto flex max-w-[230px] flex-col items-center">
                  <div
                    className="relative h-48 w-48 rounded-full border-8 border-white shadow-lg"
                    style={{ background: buildWheelGradient() }}
                  >
                    <div className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-center text-[10px] font-bold text-rose-600 shadow">
                      {t('spinTitle')}
                    </div>
                  </div>
                  {form.prizes.length === 0 && (
                    <p className="mt-3 text-center text-xs text-gray-400">
                      {t('spinPreviewEmpty')}
                    </p>
                  )}
                </div>

                <div className="mt-4 space-y-2">
                  <h4 className="text-sm font-semibold text-gray-800">
                    {t('spinSummaryCheck')}
                  </h4>
                  <div className="flex justify-between text-xs text-gray-600">
                    <span>{t('spinPrizes')}</span>
                    <b>{form.prizes.length}</b>
                  </div>
                  <div className="flex justify-between text-xs text-gray-600">
                    <span>{t('spinTotalWeight')}</span>
                    <b>{totalPrizeWeight}</b>
                  </div>
                  {missingPrizeCount > 0 ? (
                    <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
                      {t('spinMissingInfo')}: {missingPrizeCount}
                    </div>
                  ) : (
                    <div className="rounded-lg bg-green-50 px-3 py-2 text-xs font-medium text-green-700">
                      {t('spinOddsPreview')}: OK
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </AdminFormDrawer>

      {confirmDialog}
    </AdminPageLayout>
  );
}
