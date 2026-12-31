import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import ImageUploadField from '../../components/common/ImageUploadField';
import { popupService } from '../../services/popupService';
import { imageService } from '../../services/imageService';
import { formatDateTime } from '../../utils/formatters';
import { getApiError } from '../../utils/errorHandler';
import { getImageUrl } from '../../utils/imageUrl';
import type { PopupBannerDto, PopupBannerRequest, PopupFrequency } from '../../types/popup';
import {
  AdminDataTable,
  AdminFormDrawer,
  AdminPageLayout,
  AdminRowActions,
  AdminSelect,
  FormField,
  useAdminConfirm,
  type AdminSelectOption,
  type AdminTableColumn,
} from '../../components/admin/ui';

const FIELD_CLS =
  'h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition-colors placeholder:text-gray-400 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30';

const FREQUENCIES: PopupFrequency[] = ['OncePerSession', 'OncePerDay', 'Always'];

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function toLocalInput(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function defaultForm(): PopupBannerRequest {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return {
    title: '',
    imageUrl: '',
    targetUrl: null,
    startsAt: toLocalInput(start),
    endsAt: toLocalInput(end),
    displayOrder: 0,
    frequency: 'OncePerDay',
  };
}

export default function AdminPopupPage() {
  const { t } = useTranslation('popup');
  const [popups, setPopups] = useState<PopupBannerDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<PopupBannerRequest>(defaultForm);
  const [initialForm, setInitialForm] = useState<PopupBannerRequest>(defaultForm);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const { confirm, confirmDialog } = useAdminConfirm();

  const load = async () => {
    setLoading(true);
    try {
      const data = await popupService.getAll();
      setPopups(data);
    } catch (err) {
      toast.error(getApiError(err, t('loadFailed')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openCreate = () => {
    const next = defaultForm();
    setEditingId(null);
    setForm(next);
    setInitialForm(next);
    setShowModal(true);
  };

  const openEdit = (popup: PopupBannerDto) => {
    const next: PopupBannerRequest = {
      title: popup.title,
      imageUrl: popup.imageUrl,
      targetUrl: popup.targetUrl,
      startsAt: popup.startsAt.slice(0, 16),
      endsAt: popup.endsAt.slice(0, 16),
      displayOrder: popup.displayOrder,
      frequency: popup.frequency,
    };
    setEditingId(popup.id);
    setForm(next);
    setInitialForm(next);
    setShowModal(true);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.title.trim()) {
      toast.error(t('titleRequired'));
      return;
    }
    if (!form.imageUrl) {
      toast.error(t('imageRequired'));
      return;
    }
    if (!form.startsAt || !form.endsAt) {
      toast.error(t('timeRequired'));
      return;
    }
    if (form.endsAt <= form.startsAt) {
      toast.error(t('endBeforeStart'));
      return;
    }

    const payload: PopupBannerRequest = {
      ...form,
      title: form.title.trim(),
      targetUrl: form.targetUrl?.trim() ? form.targetUrl.trim() : null,
    };

    setSaving(true);
    try {
      if (editingId) {
        const updated = await popupService.update(editingId, payload);
        setPopups((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
        toast.success(t('updateSuccess'));
      } else {
        const created = await popupService.create(payload);
        setPopups((prev) => [...prev, created]);
        toast.success(t('createSuccess'));
      }
      setShowModal(false);
    } catch (err) {
      toast.error(getApiError(err, t('saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (popup: PopupBannerDto) => {
    setActionId(popup.id);
    try {
      const updated = await popupService.toggle(popup.id);
      setPopups((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      toast.success(t('toggleSuccess'));
    } catch (err) {
      toast.error(getApiError(err, t('toggleFailed')));
    } finally {
      setActionId(null);
    }
  };

  const handleDelete = (popup: PopupBannerDto) => {
    confirm({
      title: t('delete'),
      message: t('deleteConfirm', { title: popup.title }),
      variant: 'danger',
      confirmLabel: t('delete'),
      onConfirm: async () => {
        setActionId(popup.id);
        try {
          await popupService.remove(popup.id);
          setPopups((prev) => prev.filter((item) => item.id !== popup.id));
          toast.success(t('deleteSuccess'));
        } catch (err) {
          toast.error(getApiError(err, t('deleteFailed')));
        } finally {
          setActionId(null);
        }
      },
    });
  };

  const frequencyOptions: AdminSelectOption[] = FREQUENCIES.map((frequency) => ({
    value: frequency,
    label: t(`frequencyOptions.${frequency}`),
  }));

  const isDirty = JSON.stringify(form) !== JSON.stringify(initialForm);

  const columns: AdminTableColumn<PopupBannerDto>[] = [
    {
      key: 'image',
      header: t('colImage'),
      render: (popup) => (
        <img
          src={getImageUrl(popup.imageUrl)}
          alt={popup.title}
          className="h-12 w-20 rounded-lg border bg-gray-50 object-cover"
        />
      ),
    },
    {
      key: 'title',
      header: t('colTitle'),
      filterType: 'text',
      filterValue: (popup) => popup.title,
      render: (popup) => (
        <>
          <div className="font-medium text-gray-800">{popup.title}</div>
          {popup.targetUrl && (
            <div className="max-w-[220px] truncate text-xs text-gray-400">{popup.targetUrl}</div>
          )}
        </>
      ),
    },
    {
      key: 'window',
      header: t('colWindow'),
      filterType: 'text',
      filterValue: (popup) => formatDateTime(popup.startsAt),
      render: (popup) => (
        <div className="text-xs text-gray-600">
          <div>{formatDateTime(popup.startsAt)}</div>
          <div className="text-gray-400">→ {formatDateTime(popup.endsAt)}</div>
        </div>
      ),
    },
    {
      key: 'frequency',
      header: t('colFrequency'),
      filterType: 'select',
      filterOptions: frequencyOptions,
      filterValue: (popup) => popup.frequency,
      render: (popup) => <span className="text-gray-600">{t(`frequencyOptions.${popup.frequency}`)}</span>,
    },
    {
      key: 'status',
      header: t('colStatus'),
      align: 'center',
      headerClassName: 'text-center',
      className: 'text-center',
      filterType: 'select',
      filterOptions: [
        { value: 'true', label: t('active') },
        { value: 'false', label: t('inactive') },
      ],
      filterValue: (popup) => String(popup.isActive),
      render: (popup) => (
        <span
          className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
            popup.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
          }`}
        >
          {popup.isActive ? t('active') : t('inactive')}
        </span>
      ),
    },
    {
      key: 'order',
      header: t('colOrder'),
      align: 'center',
      headerClassName: 'text-center',
      className: 'text-center text-gray-600',
      filterType: 'number',
      filterValue: (popup) => popup.displayOrder,
      render: (popup) => popup.displayOrder,
    },
    {
      key: 'actions',
      header: t('colActions'),
      align: 'right',
      headerClassName: 'text-right',
      className: 'text-right whitespace-nowrap',
      render: (popup) => (
        <AdminRowActions
          actions={[
            { label: t('edit'), onClick: () => openEdit(popup), variant: 'edit' },
            {
              label: popup.isActive ? t('deactivate') : t('activate'),
              onClick: () => handleToggle(popup),
              variant: 'view',
              disabled: actionId === popup.id,
            },
            {
              label: t('delete'),
              onClick: () => handleDelete(popup),
              variant: 'delete',
              disabled: actionId === popup.id,
            },
          ]}
        />
      ),
    },
  ];

  return (
    <AdminPageLayout
      title={t('adminTitle')}
      actions={
        <button
          onClick={openCreate}
          className="inline-flex h-10 items-center rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
        >
          + {t('addPopup')}
        </button>
      }
    >
      <p className="mb-3 text-sm text-gray-500">{t('adminSubtitle')}</p>

      <AdminDataTable
        columns={columns}
        data={popups}
        getRowId={(popup) => popup.id}
        isLoading={loading}
        emptyState={{
          title: t('noPopups'),
          actionLabel: t('addPopup'),
          onAction: openCreate,
        }}
      />

      <AdminFormDrawer
        open={showModal}
        onClose={() => setShowModal(false)}
        onSubmit={handleSubmit}
        title={editingId ? t('editPopup') : t('addPopup')}
        saving={saving}
        submitLabel={t('save')}
        isDirty={isDirty}
        widthClass="max-w-lg"
      >
        <FormField label={t('title')} required>
          <input
            type="text"
            className={FIELD_CLS}
            value={form.title}
            onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
            placeholder={t('titlePlaceholder')}
            autoFocus
          />
        </FormField>

        <ImageUploadField
          currentUrl={form.imageUrl}
          onUploaded={(url) => setForm((prev) => ({ ...prev, imageUrl: url ?? '' }))}
          uploadFn={imageService.uploadPopupImage}
        />

        <FormField label={t('targetUrl')}>
          <input
            type="text"
            className={FIELD_CLS}
            value={form.targetUrl ?? ''}
            onChange={(event) => setForm((prev) => ({ ...prev, targetUrl: event.target.value }))}
            placeholder={t('targetUrlPlaceholder')}
          />
        </FormField>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label={t('startsAt')} required>
            <input
              type="datetime-local"
              className={FIELD_CLS}
              value={form.startsAt}
              onChange={(event) => setForm((prev) => ({ ...prev, startsAt: event.target.value }))}
            />
          </FormField>
          <FormField label={t('endsAt')} required>
            <input
              type="datetime-local"
              className={FIELD_CLS}
              value={form.endsAt}
              onChange={(event) => setForm((prev) => ({ ...prev, endsAt: event.target.value }))}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label={t('displayOrder')}>
            <input
              type="number"
              min={0}
              className={FIELD_CLS}
              value={form.displayOrder}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, displayOrder: Number(event.target.value) }))
              }
            />
          </FormField>
          <FormField label={t('frequency')} required>
            <AdminSelect
              options={frequencyOptions}
              value={form.frequency}
              onChange={(value) =>
                setForm((prev) => ({ ...prev, frequency: (value ?? 'OncePerDay') as PopupFrequency }))
              }
              clearable={false}
            />
          </FormField>
        </div>
      </AdminFormDrawer>

      {confirmDialog}
    </AdminPageLayout>
  );
}
