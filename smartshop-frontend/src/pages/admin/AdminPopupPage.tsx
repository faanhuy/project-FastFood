import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { FiEdit2, FiPlus, FiTrash2, FiX, FiToggleLeft, FiToggleRight } from 'react-icons/fi';
import AdminLayout from '../../components/AdminLayout';
import ImageUploadField from '../../components/common/ImageUploadField';
import { popupService } from '../../services/popupService';
import { imageService } from '../../services/imageService';
import { formatDateTime } from '../../utils/formatters';
import { getApiError } from '../../utils/errorHandler';
import { getImageUrl } from '../../utils/imageUrl';
import type { PopupBannerDto, PopupBannerRequest, PopupFrequency } from '../../types/popup';

const INPUT_CLS =
  'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-rose-400 focus:outline-none';

const FREQUENCIES: PopupFrequency[] = ['OncePerSession', 'OncePerDay', 'Always'];

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

// Date -> "YYYY-MM-DDThh:mm" in local wall-clock time for <input type="datetime-local">.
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
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);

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
    setEditingId(null);
    setForm(defaultForm());
    setShowModal(true);
  };

  const openEdit = (popup: PopupBannerDto) => {
    setEditingId(popup.id);
    setForm({
      title: popup.title,
      imageUrl: popup.imageUrl,
      targetUrl: popup.targetUrl,
      startsAt: popup.startsAt.slice(0, 16),
      endsAt: popup.endsAt.slice(0, 16),
      displayOrder: popup.displayOrder,
      frequency: popup.frequency,
    });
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

  const handleDelete = async (popup: PopupBannerDto) => {
    if (!window.confirm(t('deleteConfirm', { title: popup.title }))) return;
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
  };

  return (
    <AdminLayout title={t('adminTitle')}>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-gray-500">{t('adminSubtitle')}</p>
        <button
          onClick={openCreate}
          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-rose-700"
        >
          <FiPlus size={14} />
          {t('addPopup')}
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-gray-400">{t('loading')}</div>
        ) : popups.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-400">{t('noPopups')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b bg-gray-50">
                  <th className="px-5 py-3 text-left font-semibold text-gray-600">{t('colImage')}</th>
                  <th className="px-5 py-3 text-left font-semibold text-gray-600">{t('colTitle')}</th>
                  <th className="px-5 py-3 text-left font-semibold text-gray-600">{t('colWindow')}</th>
                  <th className="px-5 py-3 text-left font-semibold text-gray-600">{t('colFrequency')}</th>
                  <th className="px-5 py-3 text-center font-semibold text-gray-600">{t('colStatus')}</th>
                  <th className="px-5 py-3 text-center font-semibold text-gray-600">{t('colOrder')}</th>
                  <th className="px-5 py-3 text-right font-semibold text-gray-600">{t('colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {popups.map((popup) => (
                  <tr key={popup.id} className="hover:bg-gray-50">
                    <td className="px-5 py-3">
                      <img
                        src={getImageUrl(popup.imageUrl)}
                        alt={popup.title}
                        className="h-12 w-20 rounded-lg border bg-gray-50 object-cover"
                      />
                    </td>
                    <td className="px-5 py-3">
                      <div className="font-medium text-gray-800">{popup.title}</div>
                      {popup.targetUrl && (
                        <div className="max-w-[220px] truncate text-xs text-gray-400">{popup.targetUrl}</div>
                      )}
                    </td>
                    <td className="px-5 py-3 text-xs text-gray-600">
                      <div>{formatDateTime(popup.startsAt)}</div>
                      <div className="text-gray-400">→ {formatDateTime(popup.endsAt)}</div>
                    </td>
                    <td className="px-5 py-3 text-gray-600">{t(`frequencyOptions.${popup.frequency}`)}</td>
                    <td className="px-5 py-3 text-center">
                      {popup.isActive ? (
                        <span className="inline-block rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                          {t('active')}
                        </span>
                      ) : (
                        <span className="inline-block rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                          {t('inactive')}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-center text-gray-600">{popup.displayOrder}</td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => openEdit(popup)}
                          className="rounded-lg p-1.5 text-gray-500 transition-colors hover:bg-gray-100 hover:text-rose-600"
                          title={t('edit')}
                        >
                          <FiEdit2 size={14} />
                        </button>
                        <button
                          onClick={() => handleToggle(popup)}
                          disabled={actionId === popup.id}
                          className={`rounded-lg p-1.5 transition-colors disabled:opacity-50 ${
                            popup.isActive
                              ? 'text-green-600 hover:bg-green-50 hover:text-green-700'
                              : 'text-gray-400 hover:bg-gray-100 hover:text-gray-600'
                          }`}
                          title={popup.isActive ? t('deactivate') : t('activate')}
                        >
                          {popup.isActive ? <FiToggleRight size={16} /> : <FiToggleLeft size={16} />}
                        </button>
                        <button
                          onClick={() => handleDelete(popup)}
                          disabled={actionId === popup.id}
                          className="rounded-lg p-1.5 text-gray-500 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                          title={t('delete')}
                        >
                          <FiTrash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <h3 className="text-base font-semibold text-gray-800">
                {editingId ? t('editPopup') : t('addPopup')}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                disabled={saving}
                className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 disabled:opacity-50"
              >
                <FiX size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  {t('title')} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  className={INPUT_CLS}
                  value={form.title}
                  onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
                  placeholder={t('titlePlaceholder')}
                  autoFocus
                />
              </div>

              <ImageUploadField
                currentUrl={form.imageUrl}
                onUploaded={(url) => setForm((prev) => ({ ...prev, imageUrl: url ?? '' }))}
                uploadFn={imageService.uploadPopupImage}
              />

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">{t('targetUrl')}</label>
                <input
                  type="text"
                  className={INPUT_CLS}
                  value={form.targetUrl ?? ''}
                  onChange={(event) => setForm((prev) => ({ ...prev, targetUrl: event.target.value }))}
                  placeholder={t('targetUrlPlaceholder')}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    {t('startsAt')} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    className={INPUT_CLS}
                    value={form.startsAt}
                    onChange={(event) => setForm((prev) => ({ ...prev, startsAt: event.target.value }))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    {t('endsAt')} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    className={INPUT_CLS}
                    value={form.endsAt}
                    onChange={(event) => setForm((prev) => ({ ...prev, endsAt: event.target.value }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">{t('displayOrder')}</label>
                  <input
                    type="number"
                    min={0}
                    className={INPUT_CLS}
                    value={form.displayOrder}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, displayOrder: Number(event.target.value) }))
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">{t('frequency')}</label>
                  <select
                    className={INPUT_CLS}
                    value={form.frequency}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, frequency: event.target.value as PopupFrequency }))
                    }
                  >
                    {FREQUENCIES.map((frequency) => (
                      <option key={frequency} value={frequency}>
                        {t(`frequencyOptions.${frequency}`)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </form>

            <div className="flex items-center gap-3 rounded-b-2xl border-t bg-gray-50 px-6 py-4">
              <button
                onClick={() => setShowModal(false)}
                disabled={saving}
                className="flex-1 rounded-lg border border-gray-200 bg-white py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 disabled:opacity-50"
              >
                {t('cancel')}
              </button>
              <button
                onClick={handleSubmit}
                disabled={saving}
                className="flex-1 rounded-lg bg-rose-600 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-50"
              >
                {saving ? t('saving') : t('save')}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
