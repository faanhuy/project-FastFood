import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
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
import {
  AdminDataTable,
  AdminFormDrawer,
  AdminPageLayout,
  AdminRowActions,
  AdminSelect,
  FormField,
  type AdminFilterField,
  type AdminSelectOption,
  type AdminTableColumn,
} from '../../components/admin/ui';

const PAGE_SIZE = 20;
const ALL = 'all';

type SourceFilter = FeedbackSource | typeof ALL;
type StatusFilter = FeedbackStatus | typeof ALL;
type CategoryFilter = FeedbackCategory | typeof ALL;

const FIELD_CLS =
  'min-h-[96px] w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 outline-none transition-colors placeholder:text-gray-400 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30';

export default function AdminFeedbackPage() {
  const { t } = useTranslation(['feedback', 'common', 'admin']);

  const [items, setItems] = useState<FeedbackDto[]>([]);
  const [allFeedback, setAllFeedback] = useState<FeedbackDto[] | null>(null);
  const [columnFilterActive, setColumnFilterActive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [source, setSource] = useState<SourceFilter>(ALL);
  const [status, setStatus] = useState<StatusFilter>(ALL);
  const [category, setCategory] = useState<CategoryFilter>(ALL);

  const [selected, setSelected] = useState<FeedbackDto | null>(null);
  const [editStatus, setEditStatus] = useState<FeedbackStatus>('New');
  const [initialStatus, setInitialStatus] = useState<FeedbackStatus>('New');
  const [adminNote, setAdminNote] = useState('');
  const [initialNote, setInitialNote] = useState('');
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

  useEffect(() => {
    if (!columnFilterActive) { setAllFeedback(null); return; }
    let cancelled = false;
    void feedbackService.adminGetAll({
      page: 1,
      pageSize: 1000,
      source: source === ALL ? undefined : source,
      status: status === ALL ? undefined : status,
      category: category === ALL ? undefined : category,
    }).then((result) => {
      if (!cancelled) setAllFeedback(result.items);
    }).catch(() => {
      if (!cancelled) setAllFeedback(null);
    });
    return () => { cancelled = true; };
  }, [columnFilterActive, source, status, category]);

  const openDetail = (item: FeedbackDto) => {
    setSelected(item);
    setEditStatus(item.status);
    setInitialStatus(item.status);
    setAdminNote(item.adminNote ?? '');
    setInitialNote(item.adminNote ?? '');
  };

  const closeDetail = () => {
    if (!saving) setSelected(null);
  };

  const handleSave = async (event?: React.FormEvent) => {
    event?.preventDefault();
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
      setInitialStatus(editStatus);
      setInitialNote(adminNote);
      toast.success(t('admin.statusUpdated'));
    } catch (err) {
      toast.error(getApiError(err, t('admin.statusUpdateFailed')));
    } finally {
      setSaving(false);
    }
  };

  const filterFields: AdminFilterField[] = [
    {
      key: 'source',
      type: 'select',
      label: t('admin.filterSource'),
      placeholder: t('common:all'),
      options: FEEDBACK_SOURCES.map((item) => ({ value: item, label: t(`source.${item}`) })),
    },
    {
      key: 'status',
      type: 'select',
      label: t('admin.filterStatus'),
      placeholder: t('common:all'),
      options: FEEDBACK_STATUSES.map((item) => ({ value: item, label: t(`status.${item}`) })),
    },
    {
      key: 'category',
      type: 'select',
      label: t('admin.filterCategory'),
      placeholder: t('common:all'),
      options: WEB_FEEDBACK_CATEGORIES.map((item) => ({ value: item, label: t(`categories.${item}`) })),
    },
  ];

  const statusOptions: AdminSelectOption[] = FEEDBACK_STATUSES.map((item) => ({
    value: item,
    label: t(`status.${item}`),
  }));

  const columns: AdminTableColumn<FeedbackDto>[] = [
    {
      key: 'category',
      header: t('admin.colCategory'),
      filterType: 'select',
      filterOptions: WEB_FEEDBACK_CATEGORIES.map((item) => ({
        value: item,
        label: t(`categories.${item}`),
      })),
      filterValue: (item) => item.category,
      render: (item) => <span className="text-sm text-gray-700">{t(`categories.${item.category}`)}</span>,
    },
    {
      key: 'content',
      header: t('admin.colContent'),
      filterType: 'text',
      filterValue: (item) => `${item.subject ?? ''} ${item.message}`,
      render: (item) => (
        <div className="max-w-xs">
          <p className="truncate font-medium text-gray-800">{item.subject || item.message}</p>
          <p className="truncate text-xs text-gray-400">{item.message}</p>
        </div>
      ),
    },
    {
      key: 'contact',
      header: t('admin.colContact'),
      filterType: 'text',
      filterValue: (item) => item.contactEmail || item.contactPhone || '',
      render: (item) => (
        <span className="text-sm text-gray-600">{item.contactEmail || item.contactPhone || '-'}</span>
      ),
    },
    {
      key: 'source',
      header: t('admin.colSource'),
      filterType: 'select',
      filterOptions: FEEDBACK_SOURCES.map((item) => ({
        value: item,
        label: t(`source.${item}`),
      })),
      filterValue: (item) => item.source,
      render: (item) => <span className="text-sm text-gray-600">{t(`source.${item.source}`)}</span>,
    },
    {
      key: 'status',
      header: t('admin.colStatus'),
      filterType: 'select',
      filterOptions: FEEDBACK_STATUSES.map((item) => ({
        value: item,
        label: t(`status.${item}`),
      })),
      filterValue: (item) => item.status,
      render: (item) => (
        <span className={`rounded-full px-2 py-1 text-xs font-medium ${FEEDBACK_STATUS_BADGE[item.status]}`}>
          {t(`status.${item.status}`)}
        </span>
      ),
    },
    {
      key: 'createdAt',
      header: t('admin.colCreatedAt'),
      filterType: 'text',
      filterValue: (item) => formatDateTime(item.createdAt),
      render: (item) => <span className="text-sm text-gray-500">{formatDateTime(item.createdAt)}</span>,
    },
    {
      key: 'actions',
      header: t('admin.colActions'),
      align: 'right',
      headerClassName: 'text-right',
      className: 'text-right whitespace-nowrap',
      render: (item) => (
        <AdminRowActions
          actions={[
            { label: t('admin.viewDetail'), onClick: () => openDetail(item), variant: 'view' },
          ]}
        />
      ),
    },
  ];

  const isDirty = editStatus !== initialStatus || adminNote !== initialNote;

  return (
    <AdminPageLayout title={t('admin.title')}>
      <p className="mb-3 text-sm text-gray-500">
        {t('admin.totalCount', { count: totalCount })}
      </p>

      <AdminDataTable
        columns={columns}
        data={items}
        allData={allFeedback ?? undefined}
        onColumnFilterActiveChange={setColumnFilterActive}
        getRowId={(item) => item.id}
        isLoading={loading}
        filters={{
          fields: filterFields,
          values: {
            source: source === ALL ? '' : source,
            status: status === ALL ? '' : status,
            category: category === ALL ? '' : category,
          },
          onChange: (key, value) => {
            if (key === 'source') setSource((value || ALL) as SourceFilter);
            else if (key === 'status') setStatus((value || ALL) as StatusFilter);
            else if (key === 'category') setCategory((value || ALL) as CategoryFilter);
            setPage(1);
          },
          onReset: () => {
            setSource(ALL);
            setStatus(ALL);
            setCategory(ALL);
            setPage(1);
          },
        }}
        pagination={{
          page,
          totalPages,
          onPageChange: setPage,
          disabled: loading,
        }}
        emptyState={{
          title: t('admin.empty'),
          description: t('emptyTableHint', { ns: 'admin' }),
        }}
      />

      <AdminFormDrawer
        open={Boolean(selected)}
        onClose={closeDetail}
        onSubmit={handleSave}
        title={t('admin.detailTitle')}
        subtitle={selected ? formatDateTime(selected.createdAt) : undefined}
        saving={saving}
        submitLabel={t('common:save')}
        isDirty={isDirty}
        widthClass="max-w-2xl"
      >
        {selected && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-3 py-1 text-xs font-medium ${FEEDBACK_STATUS_BADGE[selected.status]}`}>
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
              <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">{selected.message}</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase text-gray-400">
                  {t('admin.contactLabel')}
                </p>
                <p className="mt-1 text-sm text-gray-700">{selected.contactEmail || '-'}</p>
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

            <div className="space-y-4 border-t pt-5">
              <FormField label={t('admin.updateStatus')} required>
                <AdminSelect
                  options={statusOptions}
                  value={editStatus}
                  onChange={(value) => setEditStatus((value ?? 'New') as FeedbackStatus)}
                  clearable={false}
                />
              </FormField>
              <FormField label={t('admin.adminNote')}>
                <textarea
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  rows={3}
                  placeholder={t('admin.adminNotePlaceholder')}
                  className={FIELD_CLS}
                />
              </FormField>
            </div>
          </>
        )}
      </AdminFormDrawer>
    </AdminPageLayout>
  );
}
