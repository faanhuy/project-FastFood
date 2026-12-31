import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FiInfo, FiSave } from 'react-icons/fi';
import { AdminPageLayout } from '../../components/admin/ui';
import { PageLoading } from '../../components/ui';
import { adminLoyaltyService } from '../../services/adminLoyaltyService';
import type { LoyaltySettingDto } from '../../types/loyalty';
import { getApiError } from '../../utils/errorHandler';

const INPUT_CLS =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-200';

export default function AdminLoyaltySettingsPage() {
  const { t } = useTranslation(['admin', 'common']);

  const [settings, setSettings] = useState<LoyaltySettingDto[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await adminLoyaltyService.getSettings();
      setSettings(data);
      setDrafts(Object.fromEntries(data.map((setting) => [setting.key, setting.value])));
    } catch (err) {
      toast.error(getApiError(err, t('loyaltySettingsLoadFailed')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async (setting: LoyaltySettingDto) => {
    const value = drafts[setting.key] ?? '';
    setSavingKey(setting.key);
    try {
      const updated = await adminLoyaltyService.updateSetting(setting.key, value);
      setSettings((prev) => prev.map((item) => (item.key === updated.key ? updated : item)));
      setDrafts((prev) => ({ ...prev, [updated.key]: updated.value }));
      toast.success(t('loyaltySettingsSaved'));
    } catch (err) {
      toast.error(getApiError(err, t('loyaltySettingsSaveFailed')));
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <AdminPageLayout title={t('loyaltySettingsTitle')} onRefresh={load}>
      <div className="mb-4">
        <p className="text-sm text-gray-500">{t('loyaltySettingsSubtitle')}</p>
      </div>

      <div className="mb-4 flex items-start gap-2 rounded-2xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700">
        <FiInfo className="mt-0.5 shrink-0" size={16} aria-hidden />
        <p>{t('loyaltySettingsNote')}</p>
      </div>

      {loading ? (
        <PageLoading label={t('common:loading')} />
      ) : settings.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-white py-14 text-center text-sm text-gray-400">
          {t('loyaltySettingsEmpty')}
        </div>
      ) : (
        <div className="grid gap-3">
          {settings.map((setting) => {
            const saving = savingKey === setting.key;
            return (
              <div
                key={setting.key}
                className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-100"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <p className="break-all font-mono text-xs font-semibold text-gray-800 sm:text-sm">
                    {setting.key}
                  </p>
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                    {setting.dataType}
                  </span>
                </div>
                {setting.description && (
                  <p className="mt-1 text-xs text-gray-500">{setting.description}</p>
                )}

                <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    value={drafts[setting.key] ?? ''}
                    onChange={(event) =>
                      setDrafts((prev) => ({ ...prev, [setting.key]: event.target.value }))
                    }
                    className={INPUT_CLS}
                    aria-label={setting.key}
                  />
                  <button
                    onClick={() => handleSave(setting)}
                    disabled={saving}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-50"
                  >
                    <FiSave size={14} aria-hidden />
                    {saving ? t('saving') : t('loyaltySettingsSaveRow')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AdminPageLayout>
  );
}
