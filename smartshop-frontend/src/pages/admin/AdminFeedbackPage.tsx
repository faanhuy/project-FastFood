import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FiEye, FiX } from 'react-icons/fi';
import AdminLayout from '../../components/AdminLayout';
import Pagination from '../../components/common/Pagination';
import feedbackService from '../../services/feedbackService';
import type {
  FeedbackCategory,
  FeedbackDto,
  FeedbackSource,
  FeedbackStatus,
} from '../../types/feedback';
import {
  FEEDBACK_SOURCES,
  FEEDBACK_STATUSES,
  FEEDBACK_STATUS_BADGE,
  WEB_FEEDBACK_CATEGORIES,
} from '../../types/feedback';
import { formatDateTime } from '../../utils/formatters';
import { getApiError } from '../../utils/errorHandler';

const PAGE_SIZE = 20;
const ALL = 'all';

type SourceFilter = FeedbackSource | typeof ALL;
type StatusFilter = FeedbackStatus | typeof ALL;
type CategoryFilter = FeedbackCategory | typeof ALL;

export default function AdminFeedbackPage() {
  const { t } = useTranslation('feedback');

  const [items, setItems] = useState<FeedbackDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [source, setSource] = useState<SourceFilter>(ALL);
  const [status, setStatus] = useState<StatusFilter>(ALL);
  const [category, setCategory] = useState<CategoryFilter>(ALL);

  const [selected, setSelected] = useState<FeedbackDto | null>(null);
  const [editStatus, setEditStatus] = useState<FeedbackStatus>('New');
  const [adminNote, setAdminNote] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(
    async (currentPage: number) => {
      setLoading(true);
      try {
        const result = await feedbackService.adminGetAll({
          page: currentPage,
          pageSize: PAGE_SIZE,
          source: source === ALL ? undefined : source,
          status: status === ALL ? undefined : status,
          category: category === ALL ? undefined : category,
        });
        setItems(result.items);
        setTotalPages(Math.max(1, result.totalPages));
        setTotalCount(result.totalCount);
      } catch (err) {
        toast.error(getApiError(err, t('admin.loadFailed')));
      } finally {
        setLoading(false);
      }
    },
    [source, status, category, t]
  );

  useEffect(() => {
    void loadData(page);
  }, [loadData, page]);

  const openDetail = (item: FeedbackDto) => {
    setSelected(item);
    setEditStatus(item.status);
    setAdminNote(item.adminNote ?? '');
  };

  const closeDetail = () => {
    if (!saving) setSelected(null);
  };

  const handleSave = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const updated = await feedbackService.adminUpdateStatus(
        selected.id,
        editStatus,
        adminNote.trim() || undefined
      );
      setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setSelected(updated);
      toast.success(t('admin.statusUpdated'));
    } catch (err) {
      toast.error(getApiError(err, t('admin.statusUpdateFailed')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout title={t('admin.title')}>
      <div className="p-6">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">{t('admin.title')}</h1>
            <p className="mt-1 text-sm text-gray-500">
              {t('admin.totalCount', { count: totalCount })}
            </p>
          </div>
        </div>

        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              {t('admin.filterSource')}
            </label>
            <select
              value={source}
              onChange={(e) => {
                setSource(e.target.value as SourceFilter);
                setPage(1);
              }}
              className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value={ALL}>{t('common:all')}</option>
              {FEEDBACK_SOURCES.map((item) => (
                <option key={item} value={item}>
                  {t(`source.${item}`)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              {t('admin.filterStatus')}
            </label>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as StatusFilter);
                setPage(1);
              }}
              className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value={ALL}>{t('common:all')}</option>
              {FEEDBACK_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {t(`status.${item}`)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              {t('admin.filterCategory')}
            </label>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as CategoryFilter);
                setPage(1);
              }}
              className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value={ALL}>{t('common:all')}</option>
              {WEB_FEEDBACK_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {t(`categories.${item}`)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading && items.length === 0 ? (
          <div className="rounded-lg bg-white p-8 text-center text-gray-400">
            {t('common:loading')}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-lg bg-white p-8 text-center text-gray-500">
            {t('admin.empty')}
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border bg-white">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                      {t('admin.colCategory')}
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                      {t('admin.colContent')}
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                      {t('admin.colContact')}
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                      {t('admin.colSource')}
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                      {t('admin.colStatus')}
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                      {t('admin.colCreatedAt')}
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                      {t('admin.colActions')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {items.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => openDetail(item)}
                      className="cursor-pointer hover:bg-gray-50"
                    >
                      <td className="px-4 py-3 text-sm">{t(`categories.${item.category}`)}</td>
                      <td className="max-w-xs px-4 py-3 text-sm">
                        <p className="truncate font-medium text-gray-800">
                          {item.subject || item.message}
                        </p>
                        <p className="truncate text-xs text-gray-400">{item.message}</p>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {item.contactEmail || item.contactPhone || '-'}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {t(`source.${item.source}`)}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <span
                          className={`rounded-full px-2 py-1 text-xs font-medium ${
                            FEEDBACK_STATUS_BADGE[item.status]
                          }`}
                        >
                          {t(`status.${item.status}`)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-500">
                        {formatDateTime(item.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDetail(item);
                          }}
                          className="rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-blue-600"
                          aria-label={t('admin.viewDetail')}
                        >
                          <FiEye size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!loading && items.length > 0 && (
          <div className="mt-4 flex justify-end">
            <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
          </div>
        )}
      </div>

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDetail();
          }}
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-white">
            <div className="flex items-center justify-between border-b p-6">
              <div>
                <h2 className="text-lg font-bold">{t('admin.detailTitle')}</h2>
                <p className="mt-0.5 text-xs text-gray-400">
                  {formatDateTime(selected.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={closeDetail}
                className="text-gray-400 hover:text-gray-600"
                aria-label={t('common:close')}
              >
                <FiX size={20} />
              </button>
            </div>

            <div className="space-y-5 p-6">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    FEEDBACK_STATUS_BADGE[selected.status]
                  }`}
                >
                  {t(`status.${selected.status}`)}
                </span>
                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-600">
                  {t(`source.${selected.source}`)}
                </span>
                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-600">
                  {t(`categories.${selected.category}`)}
                </span>
                {selected.rating !== null && (
                  <span className="rounded-full bg-yellow-50 px-3 py-1 text-xs text-yellow-700">
                    {t('admin.ratingValue', { rating: selected.rating })}
                  </span>
                )}
              </div>

              {selected.subject && (
                <div>
                  <p className="text-xs font-semibold uppercase text-gray-400">
                    {t('admin.subjectLabel')}
                  </p>
                  <p className="mt-1 text-sm font-medium text-gray-800">{selected.subject}</p>
                </div>
              )}

              <div>
                <p className="text-xs font-semibold uppercase text-gray-400">
                  {t('admin.messageLabel')}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">
                  {selected.message}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase text-gray-400">
                    {t('admin.contactLabel')}
                  </p>
                  <p className="mt-1 text-sm text-gray-700">
                    {selected.contactEmail || '-'}
                  </p>
                  <p className="text-sm text-gray-700">{selected.contactPhone || '-'}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase text-gray-400">
                    {t('admin.referenceLabel')}
                  </p>
                  <p className="mt-1 text-sm text-gray-700">
                    {t('admin.orderIdLabel')}: {selected.orderId || '-'}
                  </p>
                  <p className="text-sm text-gray-700">
                    {t('admin.shipmentIdLabel')}: {selected.shipmentId || '-'}
                  </p>
                  <p className="break-all text-sm text-gray-700">
                    {t('admin.pageUrlLabel')}: {selected.pageUrl || '-'}
                  </p>
                </div>
              </div>

              <div className="border-t pt-5">
                <label
                  htmlFor="admin-feedback-status"
                  className="mb-1.5 block text-sm font-medium text-gray-700"
                >
                  {t('admin.updateStatus')}
                </label>
                <select
                  id="admin-feedback-status"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as FeedbackStatus)}
                  className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {FEEDBACK_STATUSES.map((item) => (
                    <option key={item} value={item}>
                      {t(`status.${item}`)}
                    </option>
                  ))}
                </select>

                <label
                  htmlFor="admin-feedback-note"
                  className="mb-1.5 mt-4 block text-sm font-medium text-gray-700"
                >
                  {t('admin.adminNote')}
                </label>
                <textarea
                  id="admin-feedback-note"
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  rows={3}
                  placeholder={t('admin.adminNotePlaceholder')}
                  className="w-full resize-none rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={closeDetail}
                    disabled={saving}
                    className="flex-1 rounded-lg border px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    {t('common:cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSave()}
                    disabled={saving}
                    className="flex-1 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {saving ? t('common:processing') : t('common:save')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
