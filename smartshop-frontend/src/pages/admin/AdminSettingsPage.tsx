import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FiEdit2, FiPlus, FiSearch, FiTrash2 } from 'react-icons/fi';
import AdminLayout from '../../components/AdminLayout';
import { Modal, PageLoading } from '../../components/ui';
import { useConfirm } from '../../hooks/useConfirm';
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

export default function AdminSettingsPage() {
  const { t } = useTranslation(['admin', 'common']);
  const { confirm, ConfirmDialog } = useConfirm();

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

  const handleSave = async () => {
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

  const handleDelete = async (setting: AppSettingDto) => {
    const ok = await confirm({
      title: t('settingsDeleteTitle'),
      message: t('settingsDeleteMessage', { key: setting.key }),
      variant: 'danger',
      confirmLabel: t('common:delete'),
      cancelLabel: t('common:cancel'),
    });
    if (!ok) return;

    try {
      await appSettingService.remove(setting.key);
      toast.success(t('settingsDeleted'));
      await load();
    } catch (err) {
      toast.error(getApiError(err, t('settingsDeleteFailed')));
    }
  };

  const isEditing = !!form && settings.some((setting) => setting.key === form.key);
  const inputCls =
    'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-200';

  return (
    <AdminLayout title={t('navSettings')}>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-gray-500">{t('settingsSubtitle')}</p>
        <div className="flex gap-2">
          <div className="relative flex-1 sm:w-64">
            <FiSearch
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              aria-hidden
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('settingsSearchPlaceholder')}
              className={`${inputCls} pl-8`}
            />
          </div>
          <button
            onClick={openCreate}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
          >
            <FiPlus size={15} aria-hidden />
            <span className="hidden sm:inline">{t('settingsAdd')}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <PageLoading label={t('common:loading')} />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-white py-14 text-center text-sm text-gray-400">
          {settings.length === 0 ? t('settingsEmpty') : t('settingsNoMatch')}
        </div>
      ) : (
        <ul className="space-y-2">
          {filtered.map((setting) => (
            <li key={setting.key} className="rounded-xl border bg-white p-3 sm:p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-all font-mono text-xs font-semibold text-gray-800 sm:text-sm">
                    {setting.key}
                  </p>
                  {setting.description && (
                    <p className="mt-0.5 text-xs text-gray-500">{setting.description}</p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    onClick={() => openEdit(setting)}
                    title={t('common:edit')}
                    aria-label={t('common:edit')}
                    className="rounded-lg bg-gray-50 p-2 text-gray-600 transition-colors hover:bg-gray-100"
                  >
                    <FiEdit2 size={14} aria-hidden />
                  </button>
                  <button
                    onClick={() => handleDelete(setting)}
                    title={t('common:delete')}
                    aria-label={t('common:delete')}
                    className="rounded-lg bg-red-50 p-2 text-red-600 transition-colors hover:bg-red-100"
                  >
                    <FiTrash2 size={14} aria-hidden />
                  </button>
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                  {setting.dataType}
                </span>
                <code className="break-all rounded bg-rose-50 px-2 py-0.5 text-xs text-rose-700">
                  {setting.value || '—'}
                </code>
                <span className="text-[11px] text-gray-400">
                  {t('settingsUpdatedAt')} {new Date(setting.updatedAt).toLocaleString('vi-VN')}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        isOpen={form !== null}
        onClose={() => !saving && setForm(null)}
        title={isEditing ? t('settingsEditTitle') : t('settingsAddTitle')}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setForm(null)}
              disabled={saving}
              className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200 disabled:opacity-50"
            >
              {t('common:cancel')}
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {saving ? t('common:saving') : t('common:save')}
            </button>
          </div>
        }
      >
        {form && (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-600">
                {t('settingsKey')}
              </label>
              <input
                value={form.key}
                onChange={(e) => setForm({ ...form, key: e.target.value })}
                disabled={isEditing}
                placeholder="AI:Search:TopN"
                className={`${inputCls} font-mono disabled:bg-gray-100 disabled:text-gray-500`}
              />
              {isEditing && (
                <p className="mt-1 text-[11px] text-gray-400">{t('settingsKeyLockedHint')}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('settingsValue')}
                </label>
                <input
                  value={form.value}
                  onChange={(e) => setForm({ ...form, value: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-600">
                  {t('settingsType')}
                </label>
                <select
                  value={form.dataType}
                  onChange={(e) =>
                    setForm({ ...form, dataType: e.target.value as AppSettingDataType })
                  }
                  className={inputCls}
                >
                  {DATA_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-600">
                {t('settingsDescription')}
              </label>
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={2}
                className={inputCls}
              />
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog />
    </AdminLayout>
  );
}
