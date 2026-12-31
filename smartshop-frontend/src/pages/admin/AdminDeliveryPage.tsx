import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { AdminPageLayout, useAdminConfirm } from '../../components/admin/ui';
import AssignCourierModal from '../../components/admin/AssignCourierModal';
import CourierManagementPanel from '../../components/admin/CourierManagementPanel';
import ShipmentFilters from '../../components/admin/shipment/ShipmentFilters';
import ShipmentTable from '../../components/admin/shipment/ShipmentTable';
import { PageLoading } from '../../components/ui';
import Pagination from '../../components/common/Pagination';
import { deliveryService } from '../../services/deliveryService';
import { storeService } from '../../services/storeService';
import type { AdminStore } from '../../types/store';
import type {
  DispatchAlert,
  DispatchSummary,
  ShipmentListItem,
  ShipmentStatus,
} from '../../types/delivery';
import { getApiError } from '../../utils/errorHandler';

const PAGE_SIZE = 20;
const ALERT_STORAGE_PREFIX = 'smartshop:dispatch-alerted:';
const MAX_ALERT_TOASTS_PER_POLL = 3;

export default function AdminDeliveryPage() {
  const { t } = useTranslation('admin');
  const { confirm, confirmDialog } = useAdminConfirm();

  const [shipments, setShipments] = useState<ShipmentListItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<ShipmentStatus | ''>('');
  const [storeFilter, setStoreFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  // Mặc định điều phối chỉ nhìn đơn chưa gán tài xế; bỏ chọn để xem toàn bộ.
  const [unassignedOnly, setUnassignedOnly] = useState(true);
  // Chỉ hiện đơn Pending chưa gán đã chờ quá SLA (backend sắp xếp cũ nhất trước).
  const [staleOnly, setStaleOnly] = useState(false);

  const [summary, setSummary] = useState<DispatchSummary | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [stores, setStores] = useState<AdminStore[]>([]);
  // Một state cho cả gán lẻ và gán hàng loạt: danh sách đơn + chi nhánh (null khi gán nhiều).
  const [assignTarget, setAssignTarget] = useState<{
    shipmentIds: string[];
    storeId: string | null;
    currentCourierId?: string | null;
  } | null>(null);
  // Tab nằm trên URL (?tab=couriers) để link trực tiếp và giữ tab khi refresh.
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'couriers' ? 'couriers' : 'shipments';
  const setTab = (next: 'shipments' | 'couriers') =>
    setSearchParams(next === 'couriers' ? { tab: 'couriers' } : {});
  // Tăng sau khi gán tài xế / bấm làm mới để effect tải lại đúng trang hiện tại.
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    storeService
      .getAdminStores()
      .then(setStores)
      .catch((err: unknown) => toast.error(getApiError(err, t('shipmentsLoadStoresFailed'))));
  }, [t]);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      try {
        const result = await deliveryService.getShipments({
          status: statusFilter || undefined,
          storeId: storeFilter || undefined,
          date: dateFilter || undefined,
          unassigned: unassignedOnly,
          stale: staleOnly,
          page,
          pageSize: PAGE_SIZE,
        });
        if (cancelled) return;

        setShipments(result.items);
        setTotalCount(result.totalCount);
        setTotalPages(result.totalPages);
        // Checkbox chọn đơn chỉ có ý nghĩa với trang hiện tại → reset mỗi lần tải lại.
        setSelectedIds(new Set());
      } catch (err) {
        if (!cancelled) toast.error(getApiError(err, t('shipmentsLoadFailed')));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [page, statusFilter, storeFilter, dateFilter, unassignedOnly, staleOnly, reloadKey, t]);

  // Poll snapshot điều phối mỗi 60s để cập nhật banner + cảnh báo SLA.
  useEffect(() => {
    let cancelled = false;

    // Mỗi shipment chỉ toast cảnh báo một lần (lưu localStorage qua các lần refresh).
    const showNewAlerts = (alerts: DispatchAlert[]) => {
      let shown = 0;
      for (const alert of alerts) {
        if (shown >= MAX_ALERT_TOASTS_PER_POLL) break;

        const storageKey = `${ALERT_STORAGE_PREFIX}${alert.shipmentId}`;
        try {
          if (localStorage.getItem(storageKey)) continue;
          localStorage.setItem(storageKey, String(Date.now()));
        } catch {
          // localStorage bị chặn → vẫn hiện toast, chỉ là không nhớ được.
        }

        shown += 1;
        if (alert.level === 'overdue') {
          toast.error(
            t('shipmentAlertOverdue', { code: alert.code, minutes: alert.waitingMinutes }),
          );
        } else {
          toast(t('shipmentAlertNear', { code: alert.code, minutes: alert.waitingMinutes }), {
            icon: '⏳',
          });
        }
      }
    };

    const loadSummary = async () => {
      try {
        const result = await deliveryService.getDispatchSummary(storeFilter || undefined);
        if (cancelled) return;
        setSummary(result);
        showNewAlerts(result.alerts);
      } catch {
        // Poll nền: lỗi mạng tạm thời không nên spam toast.
      }
    };

    void loadSummary();
    const timer = window.setInterval(() => {
      void loadSummary();
    }, 60_000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [storeFilter, reloadKey, t]);

  // Mọi filter đổi đều quay về trang 1 để không lạc trang khi kết quả rút ngắn.
  const changeStatus = (value: ShipmentStatus | '') => {
    setStatusFilter(value);
    setPage(1);
  };
  const changeStore = (value: string) => {
    setStoreFilter(value);
    setPage(1);
  };
  const changeDate = (value: string) => {
    setDateFilter(value);
    setPage(1);
  };
  const changeUnassigned = (value: boolean) => {
    setUnassignedOnly(value);
    setPage(1);
  };
  const changeStale = (value: boolean) => {
    setStaleOnly(value);
    setPage(1);
  };

  const resetFilters = () => {
    setStatusFilter('');
    setStoreFilter('');
    setDateFilter('');
    setUnassignedOnly(true);
    setStaleOnly(false);
    setPage(1);
  };

  const toggleShipment = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelectedIds((prev) => {
      const allSelected =
        shipments.length > 0 && shipments.every((shipment) => prev.has(shipment.id));
      return allSelected ? new Set() : new Set(shipments.map((shipment) => shipment.id));
    });
  };

  const handleAutoAssign = () => {
    confirm({
      title: t('shipmentAutoAssign'),
      message: t('shipmentAutoAssignConfirm'),
      variant: 'warning',
      confirmLabel: t('shipmentAutoAssign'),
      cancelLabel: t('cancel', { ns: 'common' }),
      onConfirm: async () => {
        try {
          const result = await deliveryService.autoAssign();
          toast.success(
            t('shipmentAutoAssignDone', { assigned: result.assigned, skipped: result.skipped }),
          );
          setReloadKey((key) => key + 1);
        } catch (err) {
          toast.error(getApiError(err, t('shipmentAutoAssignFailed')));
          throw err;
        }
      },
    });
  };

  // Huỷ nhiều vận đơn: chỉ Pending/Assigned huỷ được (state machine ở Shipment),
  // các đơn khác sẽ lỗi và được đếm riêng thay vì chặn cả loạt.
  const handleCancelSelected = () => {
    const ids = [...selectedIds];
    if (ids.length === 0) return;

    confirm({
      title: t('shipmentCancelTitle'),
      message: t('shipmentCancelBulkMessage', { count: ids.length }),
      variant: 'danger',
      confirmLabel: t('shipmentCancel'),
      cancelLabel: t('cancel', { ns: 'common' }),
      onConfirm: async () => {
        const results = await Promise.allSettled(
          ids.map((id) => deliveryService.cancelShipment(id))
        );
        const success = results.filter((r) => r.status === 'fulfilled').length;
        const failed = results.length - success;

        if (success > 0) toast.success(t('shipmentCancelSuccess', { count: success }));
        if (failed > 0) toast.error(t('shipmentCancelFailed', { count: failed }));

        setSelectedIds(new Set());
        setReloadKey((key) => key + 1);
      },
    });
  };

  return (
    <AdminPageLayout title={t('shipmentsTitle')} onRefresh={() => setReloadKey((key) => key + 1)}>
      {/* Tabs: vận đơn và hồ sơ tài xế là 2 mảng dữ liệu khác nhau của Delivery. */}
      <div className="mb-4 flex gap-1 border-b border-gray-200">
        <button
          onClick={() => setTab('shipments')}
          className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'shipments'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          {t('deliveryTabShipments')}
        </button>
        <button
          onClick={() => setTab('couriers')}
          className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'couriers'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          {t('deliveryTabCouriers')}
        </button>
      </div>

      {tab === 'couriers' && <CourierManagementPanel stores={stores} />}

      {tab === 'shipments' && (
        <>
          <ShipmentFilters
            stores={stores}
            status={statusFilter}
            storeId={storeFilter}
            date={dateFilter}
            unassignedOnly={unassignedOnly}
            staleOnly={staleOnly}
            onStatusChange={changeStatus}
            onStoreChange={changeStore}
            onDateChange={changeDate}
            onUnassignedChange={changeUnassigned}
            onStaleChange={changeStale}
            onReset={resetFilters}
          />

          {summary && (summary.overdueCount > 0 || summary.nearDeadlineCount > 0) && (
            <div
              className={`mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-4 py-3 text-sm ${
                summary.overdueCount > 0
                  ? 'border-red-200 bg-red-50 text-red-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
            >
              {summary.overdueCount > 0 && (
                <span className="font-semibold">
                  {t('dispatchBannerOverdue', { count: summary.overdueCount })}
                </span>
              )}
              {summary.nearDeadlineCount > 0 && (
                <span>{t('dispatchBannerNear', { count: summary.nearDeadlineCount })}</span>
              )}
              {summary.oldestWaitingMinutes !== null && (
                <span className="text-xs opacity-80">
                  {t('dispatchBannerOldest', { minutes: summary.oldestWaitingMinutes })}
                </span>
              )}
              {summary.overdueCount > 0 && (
                <button
                  onClick={() => changeStale(true)}
                  className="ml-auto rounded-lg border border-current px-2.5 py-1 text-xs font-medium transition-colors hover:bg-white/50"
                >
                  {t('dispatchBannerViewOverdue')}
                </button>
              )}
            </div>
          )}

          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-gray-400">
              {t('shipmentsTotal', { count: totalCount })}
            </p>
            <button
              onClick={handleAutoAssign}
              className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50"
            >
              {t('shipmentAutoAssign')}
            </button>
          </div>

          {selectedIds.size > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-700">
              <span className="font-medium">
                {t('shipmentBulkSelected', { count: selectedIds.size })}
              </span>
              <button
                onClick={() =>
                  setAssignTarget({ shipmentIds: [...selectedIds], storeId: null })
                }
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-700"
              >
                {t('shipmentBulkAssign')}
              </button>
              <button
                onClick={handleCancelSelected}
                className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-red-700"
              >
                {t('shipmentBulkCancel')}
              </button>
              <button
                onClick={() => setSelectedIds(new Set())}
                className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100"
              >
                {t('shipmentBulkClear')}
              </button>
            </div>
          )}

          {loading ? (
            <PageLoading label={t('loading', { ns: 'common' })} />
          ) : (
            <>
              <ShipmentTable
                shipments={shipments}
                onAssign={(shipment) =>
                  setAssignTarget({
                    shipmentIds: [shipment.id],
                    storeId: shipment.storeId,
                    currentCourierId: shipment.courierId,
                  })
                }
                selectedIds={selectedIds}
                onToggle={toggleShipment}
                onToggleAll={toggleAll}
              />

              <Pagination
                page={page}
                totalPages={totalPages}
                onPageChange={setPage}
                disabled={loading}
              />
            </>
          )}
        </>
      )}

      {assignTarget && (
        <AssignCourierModal
          shipmentIds={assignTarget.shipmentIds}
          storeId={assignTarget.storeId}
          stores={stores}
          currentCourierId={assignTarget.currentCourierId}
          onClose={() => setAssignTarget(null)}
          onAssigned={() => {
            setAssignTarget(null);
            setSelectedIds(new Set());
            setReloadKey((key) => key + 1);
          }}
        />
      )}

      {confirmDialog}
    </AdminPageLayout>
  );
}
