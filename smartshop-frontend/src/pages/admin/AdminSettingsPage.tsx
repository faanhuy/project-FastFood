import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FiPlus } from 'react-icons/fi';
import {
  AdminDataTable,
  AdminFormDrawer,
  AdminPageLayout,
  AdminRowActions,
  AdminSelect,
  FormField,
  useAdminConfirm,
  type AdminTableColumn,
} from '../../components/admin/ui';
import { appSettingService } from '../../services/appSettingService';
import type { AppSettingDto, AppSettingDataType } from '../../types/appSetting';
import { getApiError } from '../../utils/errorHandler';

const DATA_TYPES: AppSettingDataType[] = ['text', 'number', 'boolean'];

interface SettingForm {
  key: string;
  value: string;
  dataType: AppSettingDataType;
  description: string;
}

const EMPTY_FORM: SettingForm = { key: '', value: '', dataType: 'text', description: '' };

const INPUT_CLS =
  'h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition-colors placeholder:text-gray-400 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30 disabled:bg-gray-50 disabled:text-gray-500';

export default function AdminSettingsPage() {
  const { t, i18n } = useTranslation(['admin', 'common']);
  const { confirm, confirmDialog } = useAdminConfirm();
  const locale = i18n.language === 'vi' ? 'vi-VN' : 'en-US';

  const [settings, setSettings] = useState<AppSettingDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<SettingForm | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      setSettings(await appSettingService.getAll());
    } catch (err) {
      toast.error(getApiError(err, t('settingsLoadFailed')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return settings;
    return settings.filter((setting) =>
      [setting.key, setting.value, setting.description ?? '']
        .some((value) => value.toLowerCase().includes(keyword))
    );
  }, [settings, search]);

  const openCreate = () => setForm({ ...EMPTY_FORM });

  const openEdit = (setting: AppSettingDto) =>
    setForm({
      key: setting.key,
      value: setting.value,
      dataType: (DATA_TYPES.includes(setting.dataType as AppSettingDataType)
        ? setting.dataType
        : 'text') as AppSettingDataType,
      description: setting.description ?? '',
    });

  const isEditing = !!form && settings.some((setting) => setting.key === form.key);

  const isFormDirty = useMemo(() => {
    if (!form) return false;
    if (!isEditing) {
      return (
        form.key !== EMPTY_FORM.key ||
        form.value !== EMPTY_FORM.value ||
        form.dataType !== EMPTY_FORM.dataType ||
        form.description !== EMPTY_FORM.description
      );
    }
    const original = settings.find((setting) => setting.key === form.key);
    if (!original) return true;
    return (
      form.value !== original.value ||
      form.dataType !== original.dataType ||
      form.description !== (original.description ?? '')
    );
  }, [form, isEditing, settings]);

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!form) return;
    if (!form.key.trim()) {
      toast.error(t('settingsKeyRequired'));
      return;
    }
    setSaving(true);
    try {
      await appSettingService.upsert({
        key: form.key.trim(),
        value: form.value,
        dataType: form.dataType,
        description: form.description.trim() || null,
      });
      toast.success(t('settingsSaved'));
      setForm(null);
      await load();
    } catch (err) {
      toast.error(getApiError(err, t('settingsSaveFailed')));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (setting: AppSettingDto) => {
    confirm({
      title: t('settingsDeleteTitle'),
      message: t('settingsDeleteMessage', { key: setting.key }),
      variant: 'danger',
      confirmLabel: t('common:delete'),
      cancelLabel: t('common:cancel'),
      onConfirm: async () => {
        try {
          await appSettingService.remove(setting.key);
          toast.success(t('settingsDeleted'));
          await load();
        } catch (err) {
          toast.error(getApiError(err, t('settingsDeleteFailed')));
          throw err;
        }
      },
    });
  };

  const columns: AdminTableColumn<AppSettingDto>[] = [
    {
      key: 'key',
      header: t('settingsKey'),
      filterType: 'text',
      filterValue: (setting) => setting.key,
      render: (setting) => (
        <span className="break-all font-mono text-xs font-semibold text-gray-800 sm:text-sm">
          {setting.key}
        </span>
      ),
    },
    {
      key: 'value',
      header: t('settingsValue'),
      filterType: 'text',
      filterValue: (setting) => setting.value,
      render: (setting) => (
        <code className="break-all rounded bg-rose-50 px-2 py-0.5 text-xs text-rose-700">
          {setting.value || '—'}
        </code>
      ),
    },
    {
      key: 'dataType',
      header: t('settingsType'),
      filterType: 'select',
      filterOptions: DATA_TYPES.map((type) => ({ value: type, label: type })),
      filterValue: (setting) => setting.dataType,
      render: (setting) => (
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
          {setting.dataType}
        </span>
      ),
    },
    {
      key: 'description',
      header: t('settingsDescription'),
      filterType: 'text',
      filterValue: (setting) => setting.description ?? '',
      render: (setting) => (
        <span className="text-xs text-gray-500">{setting.description || '—'}</span>
      ),
    },
    {
      key: 'updatedAt',
      header: t('settingsUpdatedAt'),
      filterType: 'date',
      filterValue: (setting) => setting.updatedAt.slice(0, 10),
      render: (setting) => (
        <span className="text-xs text-gray-400">
          {new Date(setting.updatedAt).toLocaleString(locale)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('actions'),
      align: 'right',
      headerClassName: 'text-right',
      render: (setting) => (
        <AdminRowActions
          actions={[
            {
              label: t('common:edit'),
              onClick: () => openEdit(setting),
              variant: 'edit',
            },
            {
              label: t('common:delete'),
              onClick: () => handleDelete(setting),
              variant: 'delete',
            },
          ]}
        />
      ),
    },
  ];

  return (
    <AdminPageLayout
      title={t('navSettings')}
      onRefresh={load}
      actions={
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
        >
          <FiPlus size={15} aria-hidden />
          {t('settingsAdd')}
        </button>
      }
    >
      <p className="mb-3 text-sm text-gray-500">{t('settingsSubtitle')}</p>

      <AdminDataTable
        columns={columns}
        data={filtered}
        getRowId={(setting) => setting.key}
        isLoading={loading}
        filters={{
          fields: [
            {
              key: 'search',
              label: t('settingsSearchPlaceholder'),
              type: 'search',
              placeholder: t('settingsSearchPlaceholder'),
            },
          ],
          values: { search },
          onChange: (key, value) => {
            if (key === 'search') setSearch(value);
          },
          onReset: () => setSearch(''),
          isLoading: loading,
        }}
        emptyState={{
          title: settings.length === 0 ? t('settingsEmpty') : t('settingsNoMatch'),
        }}
      />

      <AdminFormDrawer
        open={form !== null}
        onClose={() => {
          if (!saving) setForm(null);
        }}
        onSubmit={handleSave}
        title={isEditing ? t('settingsEditTitle') : t('settingsAddTitle')}
        saving={saving}
        submitLabel={t('common:save')}
        cancelLabel={t('common:cancel')}
        isDirty={isFormDirty}
      >
        {form && (
          <>
            <FormField label={t('settingsKey')} required>
              <input
                value={form.key}
                onChange={(e) => setForm({ ...form, key: e.target.value })}
                disabled={isEditing}
                placeholder="AI:Search:TopN"
                className={`${INPUT_CLS} font-mono`}
              />
              {isEditing && (
                <p className="mt-1 text-[11px] text-gray-400">{t('settingsKeyLockedHint')}</p>
              )}
            </FormField>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormField label={t('settingsValue')} className="sm:col-span-2">
                <input
                  value={form.value}
                  onChange={(e) => setForm({ ...form, value: e.target.value })}
                  className={INPUT_CLS}
                />
              </FormField>
              <FormField label={t('settingsType')}>
                <AdminSelect
                  options={DATA_TYPES.map((type) => ({ value: type, label: type }))}
                  value={form.dataType}
                  onChange={(value) =>
                    setForm({ ...form, dataType: (value ?? 'text') as AppSettingDataType })
                  }
                  clearable={false}
                />
              </FormField>
            </div>

            <FormField label={t('settingsDescription')}>
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={3}
                className="w-full resize-none rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-700 outline-none transition-colors placeholder:text-gray-400 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30"
              />
            </FormField>
          </>
        )}
      </AdminFormDrawer>

      {confirmDialog}
    </AdminPageLayout>
  );
}
