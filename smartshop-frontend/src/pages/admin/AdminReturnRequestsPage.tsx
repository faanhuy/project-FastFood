import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { FiX } from 'react-icons/fi';
import {
  AdminDataTable,
  AdminFormDrawer,
  AdminPageLayout,
  AdminRowActions,
  type AdminTableColumn,
} from '../../components/admin/ui';
import returnRequestService from '../../services/returnRequestService';
import type { ReturnRequestDto } from '../../types/returnRequest';
import { ReturnReason, ReturnStatus, RETURN_STATUS_COLORS } from '../../types/returnRequest';
import { formatPrice, formatDateTime } from '../../utils/formatters';
import { getApiError } from '../../utils/errorHandler';

type FilterStatus = 'all' | ReturnStatus;

interface ActionModalState {
  type: 'approve' | 'reject' | 'view' | null;
  returnRequestId: string | null;
}

const PAGE_SIZE = 20;

const REASON_KEYS: Record<ReturnReason, string> = {
  [ReturnReason.Defective]: 'returnReasonDefective',
  [ReturnReason.NotAsDescribed]: 'returnReasonNotAsDescribed',
  [ReturnReason.WrongSize]: 'returnReasonWrongSize',
  [ReturnReason.ChangedMind]: 'returnReasonChangedMind',
  [ReturnReason.DeliveryFailed]: 'returnReasonDeliveryFailed',
};

export default function AdminReturnRequestsPage() {
  const { t } = useTranslation(['admin', 'common', 'order', 'toast']);
  const [returnRequests, setReturnRequests] = useState<ReturnRequestDto[]>([]);
  const [allReturnRequests, setAllReturnRequests] = useState<ReturnRequestDto[]>([]);
  const [, setColumnFilterActive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterStatus>('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [actionModal, setActionModal] = useState<ActionModalState>({
    type: null,
    returnRequestId: null,
  });
  const [adminNote, setAdminNote] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, page]);

  const loadData = async () => {
    setLoading(true);
    try {
      const statusParam = filter === 'all' ? undefined : (filter as ReturnStatus);
      const data = await returnRequestService.getAll(statusParam);
      setAllReturnRequests(data);
      setTotalPages(Math.max(1, Math.ceil(data.length / PAGE_SIZE)));
      setReturnRequests(data.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE));
    } catch (err) {
      toast.error(getApiError(err, t('toast:returnLoadFailed')));
    } finally {
      setLoading(false);
    }
  };

  const openApproveModal = (id: string) => {
    setActionModal({ type: 'approve', returnRequestId: id });
    setAdminNote('');
  };

  const openRejectModal = (id: string) => {
    setActionModal({ type: 'reject', returnRequestId: id });
    setAdminNote('');
  };

  const handleApprove = async () => {
    if (!actionModal.returnRequestId) return;
    setActionLoading(true);
    try {
      const updated = await returnRequestService.approve(
        actionModal.returnRequestId,
        { adminNote: adminNote || undefined }
      );
      setReturnRequests((prev) =>
        prev.map((r) => (r.id === updated.id ? updated : r))
      );
      toast.success(t('toast:returnApproved'));
      setActionModal({ type: null, returnRequestId: null });
    } catch (err) {
      toast.error(getApiError(err, t('toast:returnApproveFailed')));
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!actionModal.returnRequestId) return;
    if (!adminNote.trim()) {
      toast.error(t('toast:returnRejectReasonRequired'));
      return;
    }
    setActionLoading(true);
    try {
      const updated = await returnRequestService.reject(
        actionModal.returnRequestId,
        { adminNote }
      );
      setReturnRequests((prev) =>
        prev.map((r) => (r.id === updated.id ? updated : r))
      );
      toast.success(t('toast:returnRejected'));
      setActionModal({ type: null, returnRequestId: null });
    } catch (err) {
      toast.error(getApiError(err, t('toast:returnRejectFailed')));
    } finally {
      setActionLoading(false);
    }
  };

  const closeActionModal = () => {
    if (!actionLoading) {
      setActionModal({ type: null, returnRequestId: null });
      setAdminNote('');
    }
  };

  const handleSubmitAction = (event: FormEvent) => {
    event.preventDefault();
    if (actionModal.type === 'approve') void handleApprove();
    else if (actionModal.type === 'reject') void handleReject();
  };

  const statusLabel = (status: ReturnStatus) => t(`order:returnStatus_${status}`);

  const columns: AdminTableColumn<ReturnRequestDto>[] = [
    {
      key: 'order',
      header: t('returnOrderCol'),
      filterType: 'text',
      filterValue: (request) => request.orderNumber || request.orderId,
      render: (request) => (
        <span className="text-sm font-medium">
          {request.orderNumber || request.orderId.slice(0, 8).toUpperCase()}
        </span>
      ),
    },
    {
      key: 'email',
      header: t('email'),
      filterType: 'text',
      filterValue: (request) => request.userEmail ?? '',
      render: (request) => <span className="text-sm">{request.userEmail || '-'}</span>,
    },
    {
      key: 'reason',
      header: t('returnReasonCol'),
      filterType: 'select',
      filterOptions: [
        { value: ReturnReason.Defective, label: t(REASON_KEYS[ReturnReason.Defective]) },
        { value: ReturnReason.NotAsDescribed, label: t(REASON_KEYS[ReturnReason.NotAsDescribed]) },
        { value: ReturnReason.WrongSize, label: t(REASON_KEYS[ReturnReason.WrongSize]) },
        { value: ReturnReason.ChangedMind, label: t(REASON_KEYS[ReturnReason.ChangedMind]) },
        { value: ReturnReason.DeliveryFailed, label: t(REASON_KEYS[ReturnReason.DeliveryFailed]) },
      ],
      filterValue: (request) => request.reason,
      render: (request) => (
        <span className="text-sm">{t(REASON_KEYS[request.reason] ?? 'returnReasonCol')}</span>
      ),
    },
    {
      key: 'refund',
      header: t('returnRefundCol'),
      align: 'right',
      headerClassName: 'text-right',
      filterType: 'number',
      filterValue: (request) => request.refundAmount,
      render: (request) => (
        <span className="text-sm font-medium text-rose-600">
          {formatPrice(request.refundAmount)}
        </span>
      ),
    },
    {
      key: 'status',
      header: t('status'),
      filterType: 'select',
      filterOptions: [
        { value: ReturnStatus.Pending, label: statusLabel(ReturnStatus.Pending) },
        { value: ReturnStatus.Approved, label: statusLabel(ReturnStatus.Approved) },
        { value: ReturnStatus.Rejected, label: statusLabel(ReturnStatus.Rejected) },
      ],
      filterValue: (request) => request.status,
      render: (request) => (
        <span
          className={`rounded-full px-2 py-1 text-xs font-medium ${
            RETURN_STATUS_COLORS[request.status]
          }`}
        >
          {statusLabel(request.status)}
        </span>
      ),
    },
    {
      key: 'createdAt',
      header: t('createdAt'),
      filterType: 'date',
      filterValue: (request) => request.createdAt.slice(0, 10),
      render: (request) => (
        <span className="text-sm text-gray-500">{formatDateTime(request.createdAt)}</span>
      ),
    },
    {
      key: 'actions',
      header: t('actions'),
      align: 'right',
      headerClassName: 'text-right',
      render: (request) => {
        if (request.status === ReturnStatus.Pending) {
          return (
            <AdminRowActions
              actions={[
                {
                  label: t('approve'),
                  onClick: () => openApproveModal(request.id),
                  variant: 'edit',
                },
                {
                  label: t('reject'),
                  onClick: () => openRejectModal(request.id),
                  variant: 'delete',
                },
              ]}
            />
          );
        }
        if (request.adminNote) {
          return (
            <AdminRowActions
              actions={[
                {
                  label: t('viewNote'),
                  onClick: () => {
                    setAdminNote(request.adminNote || '');
                    setActionModal({ type: 'view', returnRequestId: request.id });
                  },
                  variant: 'view',
                },
              ]}
            />
          );
        }
        return <span className="text-xs text-gray-400">-</span>;
      },
    },
  ];

  return (
    <AdminPageLayout title={t('manageReturns')}>
      <AdminDataTable
        columns={columns}
        data={returnRequests}
        allData={allReturnRequests}
        onColumnFilterActiveChange={setColumnFilterActive}
        getRowId={(request) => request.id}
        isLoading={loading}
        filters={{
          fields: [
            {
              key: 'status',
              label: t('filterByStatus'),
              type: 'select',
              options: [
                { value: 'all', label: t('common:all') },
                { value: ReturnStatus.Pending, label: statusLabel(ReturnStatus.Pending) },
                { value: ReturnStatus.Approved, label: statusLabel(ReturnStatus.Approved) },
                { value: ReturnStatus.Rejected, label: statusLabel(ReturnStatus.Rejected) },
              ],
            },
          ],
          values: { status: filter },
          onChange: (key, value) => {
            if (key === 'status') {
              setFilter(value as FilterStatus);
              setPage(1);
            }
          },
          onReset: () => {
            setFilter('all');
            setPage(1);
          },
          isLoading: loading,
        }}
        pagination={{
          page,
          totalPages,
          onPageChange: setPage,
          disabled: loading,
        }}
        emptyState={{
          title: t('noReturnRequests'),
        }}
      />

      {/* View Note Modal */}
      {actionModal.type === 'view' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px]" />
          <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
              <h2 className="text-xl font-bold text-gray-900">{t('adminNoteTitle')}</h2>
              <button
                type="button"
                onClick={closeActionModal}
                aria-label={t('common:close')}
                className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
              >
                <FiX size={20} />
              </button>
            </div>
            <div className="p-5">
              <p className="whitespace-pre-wrap text-sm text-gray-700">{adminNote}</p>
              <button
                type="button"
                onClick={closeActionModal}
                className="mt-5 inline-flex h-10 w-full items-center justify-center rounded-xl border border-gray-300 bg-white text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50"
              >
                {t('common:close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Approve / Reject Drawer */}
      <AdminFormDrawer
        open={actionModal.type === 'approve' || actionModal.type === 'reject'}
        onClose={closeActionModal}
        onSubmit={handleSubmitAction}
        title={
          actionModal.type === 'approve' ? t('approveReturn') : t('rejectReturn')
        }
        saving={actionLoading}
        submitLabel={actionModal.type === 'approve' ? t('approve') : t('reject')}
        cancelLabel={t('common:cancel')}
        isDirty={adminNote.trim().length > 0}
      >
        <label className="block text-sm font-medium text-gray-700">
          {actionModal.type === 'approve'
            ? t('noteOptional')
            : t('rejectReasonRequired')}
          <textarea
            value={adminNote}
            onChange={(e) => setAdminNote(e.target.value)}
            placeholder={
              actionModal.type === 'approve'
                ? t('notePlaceholder')
                : t('rejectReasonPlaceholder')
            }
            required={actionModal.type === 'reject'}
            className="mt-1 w-full resize-none rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-700 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30"
            rows={4}
          />
        </label>
      </AdminFormDrawer>
    </AdminPageLayout>
  );
}
