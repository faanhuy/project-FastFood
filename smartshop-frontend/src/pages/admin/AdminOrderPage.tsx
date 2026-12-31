import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { FiX } from 'react-icons/fi';
import {
  AdminDataTable,
  AdminPageLayout,
  AdminRowActions,
  AdminSelect,
  useAdminConfirm,
  type AdminTableColumn,
} from '../../components/admin/ui';
import { AdminRefundModal } from '../../components/admin/AdminRefundModal';
import { OrderTimeline } from '../../components/OrderTimeline';
import { orderService } from '../../services/orderService';
import type { OrderDto, OrderStatusValue, PaymentMethod, PaymentStatus } from '../../types/order';
import { ORDER_STATUSES, resolveOrderStatus } from '../../types/order';
import { formatPrice, formatDateTime } from '../../utils/formatters';
import { getImageUrl } from '../../utils/imageUrl';
import { getApiError } from '../../utils/errorHandler';

const PAGE_SIZE = 20;

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  COD: 'COD',
  VNPay: 'VNPay',
  BankTransfer: 'Bank Transfer',
};

const PAYMENT_STATUS_CONFIG: Record<string, { cls: string }> = {
  Pending: { cls: 'bg-yellow-100 text-yellow-700' },
  Paid: { cls: 'bg-green-100 text-green-700' },
  Failed: { cls: 'bg-red-100 text-red-700' },
  Refunded: { cls: 'bg-gray-100 text-gray-600' },
};

const ORDER_STATUS_KEYS: Record<string, string> = {
  Pending: 'orderStatusPending',
  Confirmed: 'orderStatusConfirmed',
  Processing: 'orderStatusProcessing',
  Shipped: 'orderStatusShipped',
  Delivered: 'orderStatusDelivered',
  Cancelled: 'orderStatusCancelled',
  Refunded: 'orderStatusRefunded',
  Returned: 'orderStatusReturned',
};

function PaymentCell({ method, status }: { method?: PaymentMethod; status?: PaymentStatus }) {
  const { t } = useTranslation('admin');
  const methodLabel = method ? (PAYMENT_METHOD_LABEL[method] ?? method) : '—';
  const st = status ? PAYMENT_STATUS_CONFIG[status] : null;
  const statusLabel =
    status === 'Pending'
      ? t('paymentStatusPending')
      : status === 'Paid'
        ? t('paymentStatusPaid')
        : status === 'Failed'
          ? t('paymentStatusFailed')
          : t('paymentStatusRefunded');
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-gray-700">{methodLabel}</span>
      {st && (
        <span
          className={`inline-flex w-fit items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium ${st.cls}`}
        >
          {statusLabel}
        </span>
      )}
    </div>
  );
}

function PaymentDetail({
  method,
  status,
  paidAt,
  transactionId,
}: {
  method?: PaymentMethod;
  status?: PaymentStatus;
  paidAt?: string | null;
  transactionId?: string | null;
}) {
  const { t, i18n } = useTranslation('admin');
  if (!method) return null;
  const methodLabel = PAYMENT_METHOD_LABEL[method] ?? method;
  const st = status ? PAYMENT_STATUS_CONFIG[status] : null;
  const statusLabel =
    status === 'Pending'
      ? t('paymentStatusPending')
      : status === 'Paid'
        ? t('paymentStatusPaid')
        : status === 'Failed'
          ? t('paymentStatusFailed')
          : t('paymentStatusRefunded');
  const locale = i18n.language === 'vi' ? 'vi-VN' : 'en-US';
  return (
    <div className="mb-3 inline-flex flex-wrap gap-x-6 gap-y-1 rounded-xl border border-rose-100 bg-white px-4 py-2.5 text-xs">
      <div className="flex items-center gap-1.5 text-gray-500">
        <span className="font-medium text-gray-700">{t('methodLabel')}</span>
        <span>{methodLabel}</span>
      </div>
      {st && (
        <div className="flex items-center gap-1.5 text-gray-500">
          <span className="font-medium text-gray-700">{t('paymentLabel')}</span>
          <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${st.cls}`}>
            {statusLabel}
          </span>
        </div>
      )}
      {paidAt && (
        <div className="flex items-center gap-1.5 text-gray-500">
          <span className="font-medium text-gray-700">{t('paymentTimeLabel')}</span>
          <span>{new Date(paidAt).toLocaleString(locale)}</span>
        </div>
      )}
      {transactionId && (
        <div className="flex items-center gap-1.5 text-gray-500">
          <span className="font-medium text-gray-700">{t('transactionIdLabel')}</span>
          <span className="font-mono">{transactionId}</span>
        </div>
      )}
    </div>
  );
}

export default function AdminOrderPage() {
  const { t } = useTranslation(['admin', 'common']);
  const { confirm, confirmDialog } = useAdminConfirm();
  const [allOrders, setAllOrders] = useState<OrderDto[]>([]);
  const [fullOrders, setFullOrders] = useState<OrderDto[] | null>(null);
  const [columnFilterActive, setColumnFilterActive] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<number>(0);
  const [updatingIds, setUpdatingIds] = useState<Set<string>>(new Set());
  const [bulkLoading, setBulkLoading] = useState(false);
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  const [selectedOrderForDetail, setSelectedOrderForDetail] = useState<OrderDto | null>(null);
  const [showRefundModal, setShowRefundModal] = useState(false);
  const [selectedOrderForRefund, setSelectedOrderForRefund] = useState<OrderDto | null>(null);
  const [showTimelineModal, setShowTimelineModal] = useState(false);
  const [selectedOrderForTimeline, setSelectedOrderForTimeline] = useState<OrderDto | null>(null);

  const isBusy = updatingIds.size > 0;

  const statusLabel = (key: string | undefined) =>
    t(ORDER_STATUS_KEYS[key ?? ''] ?? 'orderStatusPending');

  const loadOrders = async (p: number, sf: number, showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const result = await orderService.getAllOrders({
        page: p,
        pageSize: PAGE_SIZE,
        statusFilter: sf || undefined,
        search: filterValues.search || undefined,
        createdAfter: filterValues.createdAfter || undefined,
        createdBefore: filterValues.createdBefore || undefined,
        sortBy,
        sortDirection,
      });
      setAllOrders(result.items);
      setTotalCount(result.totalCount);
    } catch {
      toast.error(t('error', { ns: 'common' }));
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    void loadOrders(page, statusFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, statusFilter, filterValues, sortBy, sortDirection]);

  useEffect(() => {
    if (!columnFilterActive) { setFullOrders(null); return; }
    let cancelled = false;
    void orderService.getAllOrders({
      page: 1,
      pageSize: 1000,
      statusFilter: statusFilter || undefined,
      search: filterValues.search || undefined,
      createdAfter: filterValues.createdAfter || undefined,
      createdBefore: filterValues.createdBefore || undefined,
      sortBy,
      sortDirection,
    }).then((result) => {
      if (!cancelled) setFullOrders(result.items);
    }).catch(() => {
      if (!cancelled) setFullOrders(null);
    });
    return () => { cancelled = true; };
  }, [columnFilterActive, statusFilter, filterValues, sortBy, sortDirection]);

  const handleConfirmBankTransfer = (orderId: string) => {
    confirm({
      title: t('confirmBankTransferTitle'),
      message: t('confirmBankTransferMessage', { code: orderId.slice(0, 8).toUpperCase() }),
      variant: 'warning',
      confirmLabel: t('confirmBankTransfer'),
      cancelLabel: t('cancel', { ns: 'common' }),
      onConfirm: async () => {
        try {
          await orderService.confirmBankTransfer(orderId);
          toast.success(t('confirmBankTransferSuccess'));
          await loadOrders(page, statusFilter, false);
        } catch (err) {
          toast.error(getApiError(err, t('confirmBankTransferFailed')));
          throw err;
        }
      },
    });
  };

  const handleBulkAction = (actionId: string, ids: string[]) => {
    const action = actionId as 'confirm' | 'ship' | 'deliver' | 'cancel';
    confirm({
      title: t('confirm', { ns: 'common' }),
      message: t('bulkConfirmMessage', { count: ids.length }),
      variant: 'warning',
      confirmLabel: t('confirm', { ns: 'common' }),
      cancelLabel: t('cancel', { ns: 'common' }),
      onConfirm: async () => {
        setBulkLoading(true);
        try {
          const result = await orderService.bulkUpdateOrders(ids, action);
          toast.success(t('bulkResultSuccess', { count: result.succeeded }));
          if (result.failed > 0) {
            toast.error(t('bulkResultFailed', { count: result.failed }));
          }
          await loadOrders(page, statusFilter, false);
        } catch (err) {
          toast.error(getApiError(err, t('error', { ns: 'common' })));
          throw err;
        } finally {
          setBulkLoading(false);
        }
      },
    });
  };

  const handleStatusChange = async (orderId: string, newStatus: OrderStatusValue) => {
    if (updatingIds.has(orderId)) return;

    const optimisticStatus =
      ORDER_STATUSES.find((s) => s.value === newStatus)?.key ?? String(newStatus);

    setUpdatingIds((prev) => {
      const next = new Set(prev);
      next.add(orderId);
      return next;
    });

    setAllOrders((prev) =>
      prev.map((order) => (order.id === orderId ? { ...order, status: optimisticStatus } : order))
    );

    try {
      await orderService.updateOrderStatus(orderId, newStatus);
      await loadOrders(page, statusFilter, false);
      toast.success(t('orderStatusUpdated'));
    } catch {
      toast.error(t('error', { ns: 'common' }));
      await loadOrders(page, statusFilter, false);
    } finally {
      setUpdatingIds((prev) => {
        const next = new Set(prev);
        next.delete(orderId);
        return next;
      });
    }
  };

  const columns: AdminTableColumn<OrderDto>[] = [
    {
      key: 'orderCode',
      header: t('orderCode'),
      filterType: 'text',
      filterValue: (order) => order.id,
      render: (order) => (
        <span className="font-mono text-xs text-gray-500">{order.id.slice(0, 8)}…</span>
      ),
    },
    {
      key: 'customer',
      header: t('customer'),
      filterType: 'text',
      filterValue: (order) => order.userName || order.userId,
      render: (order) => (
        <span className="text-xs text-gray-700">
          {order.userName || order.userId.slice(0, 8) + '…'}
        </span>
      ),
    },
    {
      key: 'address',
      header: t('address'),
      filterType: 'text',
      filterValue: (order) => order.shippingAddress,
      render: (order) => (
        <span className="block max-w-xs truncate text-xs text-gray-500" title={order.shippingAddress}>
          {order.shippingAddress}
        </span>
      ),
    },
    {
      key: 'total',
      header: t('total'),
      align: 'right',
      headerClassName: 'text-right',
      sortable: true,
      sortField: 'totalAmount',
      filterType: 'number',
      filterValue: (order) => order.totalAmount,
      render: (order) => (
        <span className="whitespace-nowrap font-semibold text-rose-600">
          {formatPrice(order.totalAmount)}
        </span>
      ),
    },
    {
      key: 'payment',
      header: t('payment'),
      render: (order) => <PaymentCell method={order.paymentMethod} status={order.paymentStatus} />,
    },
    {
      key: 'createdAt',
      header: t('createdAt'),
      sortable: true,
      sortField: 'createdAt',
      filterType: 'date',
      filterValue: (order) => order.createdAt.slice(0, 10),
      render: (order) => (
        <span className="whitespace-nowrap text-xs text-gray-400">
          {formatDateTime(order.createdAt)}
        </span>
      ),
    },
    {
      key: 'status',
      header: t('status'),
      filterType: 'select',
      filterOptions: ORDER_STATUSES.map((item) => ({
        value: String(item.value),
        label: statusLabel(item.key),
      })),
      filterValue: (order) => String(resolveOrderStatus(order.status) ?? ''),
      render: (order) => {
        const statusVal = resolveOrderStatus(order.status) ?? 0;
        const statusInfo = ORDER_STATUSES.find((s) => s.value === statusVal);
        const updating = updatingIds.has(order.id);
        const options = ORDER_STATUSES.filter(
          (s) =>
            s.value === statusVal ||
            (statusVal >= 1 &&
              statusVal <= 4 &&
              (s.value === 6 || (s.value > statusVal && s.value <= 5)))
        ).map((s) => ({ value: String(s.value), label: statusLabel(s.key) }));

        if (statusVal === 0) {
          options.push({ value: '0', label: order.status });
        }

        return (
          <div className="flex min-w-[160px] flex-col gap-1.5">
            <span
              className={`inline-flex w-fit items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                statusInfo?.color ?? 'bg-gray-100 text-gray-700'
              }`}
            >
              {statusInfo ? statusLabel(statusInfo.key) : order.status}
            </span>
            <div className="relative">
              <AdminSelect
                options={options}
                value={String(statusVal)}
                onChange={(value) => {
                  if (!value) return;
                  void handleStatusChange(order.id, Number(value) as OrderStatusValue);
                }}
                disabled={isBusy || updating}
                searchable={false}
                clearable={false}
              />
              {updating && (
                <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-white/80">
                  <svg
                    className="h-3.5 w-3.5 animate-spin text-rose-500"
                    viewBox="0 0 24 24"
                    fill="none"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8v8H4z"
                    />
                  </svg>
                  <span className="ml-1 text-[10px] font-medium text-rose-500">
                    {t('updating')}
                  </span>
                </div>
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: t('actions'),
      align: 'right',
      headerClassName: 'text-right',
      render: (order) => (
        <AdminRowActions
          actions={[
            {
              label: t('adminOrderDetails', { count: order.items.length }),
              onClick: () => setSelectedOrderForDetail(order),
              variant: 'view',
            },
            {
              label: t('refundOrderBtn'),
              onClick: () => {
                setSelectedOrderForRefund(order);
                setShowRefundModal(true);
              },
              variant: 'edit',
            },
            {
              label: t('viewTimeline'),
              onClick: () => {
                setSelectedOrderForTimeline(order);
                setShowTimelineModal(true);
              },
              variant: 'view',
            },
          ]}
        />
      ),
    },
  ];

  return (
    <AdminPageLayout
      title={t('ordersTitle')}
      onRefresh={() => void loadOrders(page, statusFilter)}
    >
      {isBusy && (
        <div className="mb-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <svg className="h-3.5 w-3.5 animate-spin text-amber-700" viewBox="0 0 24 24" fill="none">
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
          </svg>
          {t('adminOrderProcessingMsg', { count: updatingIds.size })}
        </div>
      )}

      <p className="mb-3 text-xs text-gray-400">
        {t('adminOrderTotal')} {totalCount} {t('statOrders')}
      </p>

      <AdminDataTable
        columns={columns}
        data={allOrders}
        allData={fullOrders ?? undefined}
        onColumnFilterActiveChange={setColumnFilterActive}
        getRowId={(order) => order.id}
        isLoading={loading}
        filters={{
          fields: [
            {
              key: 'search',
              type: 'search',
              label: t('filterSearch'),
              placeholder: t('filterSearch'),
            },
            {
              key: 'status',
              type: 'select',
              label: t('status'),
              options: ORDER_STATUSES.map((item) => ({
                value: String(item.value),
                label: statusLabel(item.key),
              })),
            },
            {
              key: 'createdAfter',
              type: 'date',
              label: t('filterDateFrom'),
            },
            {
              key: 'createdBefore',
              type: 'date',
              label: t('filterDateTo'),
            },
          ],
          values: {
            search: filterValues.search ?? '',
            status: statusFilter ? String(statusFilter) : '',
            createdAfter: filterValues.createdAfter ?? '',
            createdBefore: filterValues.createdBefore ?? '',
          },
          onChange: (key, value) => {
            if (key === 'status') {
              setStatusFilter(value ? Number(value) : 0);
            } else {
              setFilterValues((prev) => ({ ...prev, [key]: value }));
            }
            setPage(1);
          },
          onReset: () => {
            setFilterValues({});
            setStatusFilter(0);
            setPage(1);
          },
          isLoading: loading,
        }}
        sorting={{
          sortBy,
          sortDirection,
          onSort: (field, direction) => {
            setSortBy(field);
            setSortDirection(direction);
            setPage(1);
          },
        }}
        bulkActions={{
          actions: [
            { id: 'confirm', label: t('bulkConfirm'), variant: 'default' },
            { id: 'cancel', label: t('bulkCancel'), variant: 'danger' },
          ],
          onAction: handleBulkAction,
          isLoading: bulkLoading,
        }}
        pagination={{
          page,
          totalPages: Math.ceil(totalCount / PAGE_SIZE) || 1,
          onPageChange: setPage,
          disabled: loading || isBusy,
        }}
        emptyState={{
          title: t('noData', { ns: 'common' }),
        }}
      />

      {/* Order detail modal */}
      {selectedOrderForDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setSelectedOrderForDetail(null)}
          />
          <div className="relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  {t('adminOrderDetails', { count: selectedOrderForDetail.items.length })}
                </h2>
                <p className="mt-1 font-mono text-xs text-gray-400">
                  {selectedOrderForDetail.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrderForDetail(null)}
                aria-label={t('close')}
                className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
              >
                <FiX size={20} />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                <span>{t('customer')}:</span>
                <span className="font-medium text-gray-700">
                  {selectedOrderForDetail.userName || selectedOrderForDetail.userId}
                </span>
                <span className="text-gray-300">·</span>
                <span>{formatDateTime(selectedOrderForDetail.createdAt)}</span>
              </div>
              <p className="mb-3 text-xs text-gray-500">
                {t('address')}: {selectedOrderForDetail.shippingAddress}
              </p>

              {selectedOrderForDetail.notes && (
                <p className="mb-3 text-xs italic text-gray-500">
                  {t('adminOrderNotes')} {selectedOrderForDetail.notes}
                </p>
              )}

              <div className="mb-4 flex flex-wrap gap-2">
                {selectedOrderForDetail.paymentMethod === 'BankTransfer' &&
                  selectedOrderForDetail.paymentStatus === 'Pending' &&
                  selectedOrderForDetail.status !== 'Cancelled' && (
                    <button
                      type="button"
                      onClick={() => handleConfirmBankTransfer(selectedOrderForDetail.id)}
                      className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-100"
                    >
                      {t('confirmBankTransfer')}
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOrderForRefund(selectedOrderForDetail);
                    setShowRefundModal(true);
                    setSelectedOrderForDetail(null);
                  }}
                  className="rounded-xl border border-green-200 bg-green-50 px-3 py-1.5 text-xs font-medium text-green-700 transition-colors hover:bg-green-100"
                >
                  {t('refundOrderBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOrderForTimeline(selectedOrderForDetail);
                    setShowTimelineModal(true);
                    setSelectedOrderForDetail(null);
                  }}
                  className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100"
                >
                  {t('viewTimeline')}
                </button>
              </div>

              <PaymentDetail
                method={selectedOrderForDetail.paymentMethod}
                status={selectedOrderForDetail.paymentStatus}
                paidAt={selectedOrderForDetail.paidAt}
                transactionId={selectedOrderForDetail.vnpayTransactionId}
              />

              <div className="overflow-x-auto rounded-xl border border-gray-200">
                <table className="w-full min-w-max text-xs">
                  <thead className="bg-gray-50 text-left text-gray-500">
                    <tr className="border-b border-gray-200">
                      <th className="px-3 py-2 font-medium">{t('adminOrderImage')}</th>
                      <th className="px-3 py-2 font-medium">{t('adminOrderProduct')}</th>
                      <th className="px-3 py-2 text-right font-medium">{t('adminOrderPrice')}</th>
                      <th className="px-3 py-2 text-center font-medium">{t('adminOrderQty')}</th>
                      <th className="px-3 py-2 text-right font-medium">{t('adminOrderSubtotal')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {selectedOrderForDetail.items.map((item) => (
                      <tr key={item.productId}>
                        <td className="px-3 py-2">
                          <div className="h-10 w-10 overflow-hidden rounded-lg border border-gray-200 bg-white">
                            {item.productImageUrl ? (
                              <img
                                src={getImageUrl(item.productImageUrl)}
                                alt={item.productName}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-sm">
                                🍔
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2 font-medium text-gray-700">
                          {item.productName}
                        </td>
                        <td className="px-3 py-2 text-right text-gray-500">
                          {formatPrice(item.unitPrice)}
                        </td>
                        <td className="px-3 py-2 text-center text-gray-600">
                          ×{item.quantity}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-rose-600">
                          {formatPrice(item.subTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Refund Modal */}
      {showRefundModal && selectedOrderForRefund && (
        <AdminRefundModal
          orderId={selectedOrderForRefund.id}
          orderItems={selectedOrderForRefund.items}
          totalAmount={selectedOrderForRefund.totalAmount}
          onSuccess={() => loadOrders(page, statusFilter, false)}
          onClose={() => {
            setShowRefundModal(false);
            setSelectedOrderForRefund(null);
          }}
        />
      )}

      {/* Timeline Modal */}
      {showTimelineModal && selectedOrderForTimeline && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex min-h-screen items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
            <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
                <h3 className="text-lg font-semibold text-gray-900">{t('viewTimeline')}</h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowTimelineModal(false);
                    setSelectedOrderForTimeline(null);
                  }}
                  aria-label={t('close')}
                  className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
                >
                  <FiX size={20} />
                </button>
              </div>
              <div className="px-6 py-4">
                <OrderTimeline orderId={selectedOrderForTimeline.id} />
              </div>
            </div>
          </div>
        </div>
      )}

      {confirmDialog}
    </AdminPageLayout>
  );
}
