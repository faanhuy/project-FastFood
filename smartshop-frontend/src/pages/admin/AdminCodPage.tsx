import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { FiCheck, FiDownload, FiPlay, FiRefreshCw } from 'react-icons/fi';
import AdminLayout from '../../components/AdminLayout';
import Pagination from '../../components/common/Pagination';
import { deliveryService } from '../../services/deliveryService';
import type { CodRemittanceDto, CourierDto } from '../../types/delivery';
import { formatDateTime, formatPrice } from '../../utils/formatters';
import { getApiError } from '../../utils/errorHandler';

const PAGE_SIZE = 20;
const EXPORT_PAGE_SIZE = 100;

// Ngày hôm nay theo giờ địa phương (yyyy-mm-dd) — không dùng toISOString vì là UTC.
const todayInputValue = (): string => {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
};

const csvCell = (value: unknown): string => {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export default function AdminCodPage() {
  const { t } = useTranslation('admin');

  const [items, setItems] = useState<CodRemittanceDto[]>([]);
  const [couriers, setCouriers] = useState<CourierDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [page, setPage] = useState(1);
  const [dateFilter, setDateFilter] = useState(todayInputValue);
  const [reloadKey, setReloadKey] = useState(0);

  // Modal xác nhận nộp tiền.
  const [confirmTarget, setConfirmTarget] = useState<CodRemittanceDto | null>(null);
  const [confirmAmount, setConfirmAmount] = useState('');
  const [confirming, setConfirming] = useState(false);

  const courierName = useMemo(() => {
    const map = new Map(couriers.map((c) => [c.id, c.name]));
    return (id: string) => map.get(id) ?? id.slice(0, 8);
  }, [couriers]);

  useEffect(() => {
    deliveryService
      .getCouriers()
      .then(setCouriers)
      .catch(() => {
        /* tên tài xế chỉ để hiển thị; lỗi đã có ở phần đối soát */
      });
  }, []);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      try {
        const result = await deliveryService.getCodRemittances({
          date: dateFilter || undefined,
          page,
          pageSize: PAGE_SIZE,
        });
        if (cancelled) return;
        setItems(result.items);
        setTotalCount(result.totalCount);
        setTotalPages(result.totalPages);
      } catch (err) {
        if (!cancelled) toast.error(getApiError(err, t('codLoadFailed')));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [page, dateFilter, reloadKey, t]);

  const runAggregate = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await deliveryService.aggregateCodRemittances(dateFilter || undefined);
      toast.success(t('codAggregateDone', { date: result.date, count: result.changed }));
      setReloadKey((key) => key + 1);
    } catch (err) {
      toast.error(getApiError(err, t('codAggregateFailed')));
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = async () => {
    if (busy) return;
    setBusy(true);
    try {
      // Xuất toàn bộ dữ liệu theo filter hiện tại, không chỉ trang đang xem.
      const all: CodRemittanceDto[] = [];
      let current = 1;
      let pages = 1;
      do {
        const result = await deliveryService.getCodRemittances({
          date: dateFilter || undefined,
          page: current,
          pageSize: EXPORT_PAGE_SIZE,
        });
        all.push(...result.items);
        pages = result.totalPages;
        current += 1;
      } while (current <= pages);

      const header = [
        t('codTableCourier'),
        t('codTableDate'),
        t('codExpected'),
        t('codRemitted'),
        t('codTableStatus'),
        t('codConfirmedAt'),
      ];
      const rows = all.map((r) => [
        courierName(r.courierId),
        r.date,
        r.expectedAmount,
        r.remittedAmount,
        r.status === 'Confirmed' ? t('codStatusConfirmed') : t('codStatusPending'),
        r.confirmedAt ? formatDateTime(r.confirmedAt) : '',
      ]);
      const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');

      // BOM để Excel đọc đúng tiếng Việt.
      const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `cod-${dateFilter || 'all'}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(getApiError(err, t('codExportFailed')));
    } finally {
      setBusy(false);
    }
  };

  const openConfirm = (item: CodRemittanceDto) => {
    setConfirmTarget(item);
    setConfirmAmount(String(item.expectedAmount));
  };

  const submitConfirm = async () => {
    if (!confirmTarget || confirming) return;
    const amount = Number(confirmAmount);
    if (confirmAmount.trim() === '' || Number.isNaN(amount) || amount < 0) {
      toast.error(t('codConfirmInvalid'));
      return;
    }

    setConfirming(true);
    try {
      const updated = await deliveryService.confirmCodRemittance(confirmTarget.id, amount);
      setItems((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setConfirmTarget(null);
      toast.success(t('codConfirmSuccess'));
    } catch (err) {
      toast.error(getApiError(err, t('codConfirmFailed')));
    } finally {
      setConfirming(false);
    }
  };

  return (
    <AdminLayout title={t('codPageTitle')}>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-500">
          {t('codFilterDate')}
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </label>

        <button
          onClick={runAggregate}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-60"
        >
          <FiPlay size={14} />
          {t('codRunAggregate')}
        </button>

        <button
          onClick={exportCsv}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-600 transition-colors hover:border-gray-400 disabled:opacity-60"
        >
          <FiDownload size={14} />
          {t('codExportCsv')}
        </button>

        <button
          onClick={() => setReloadKey((key) => key + 1)}
          aria-label={t('codReload')}
          className="ml-auto rounded-lg border border-gray-200 bg-white p-2 text-gray-500 hover:border-gray-400"
        >
          <FiRefreshCw size={15} />
        </button>
      </div>

      <p className="mb-3 text-xs text-gray-400">{t('codTotalRows', { count: totalCount })}</p>

      {loading ? (
        <div className="space-y-3 rounded-xl border bg-white p-4 shadow-sm">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-10 animate-pulse rounded bg-gray-100" />
          ))}
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border bg-white shadow-sm">
            {items.length === 0 ? (
              <div className="py-16 text-center text-sm text-gray-400">{t('codEmpty')}</div>
            ) : (
              <table className="w-full text-sm">
                <thead className="border-b bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-3 text-left">{t('codTableCourier')}</th>
                    <th className="px-4 py-3 text-left">{t('codTableDate')}</th>
                    <th className="px-4 py-3 text-right">{t('codExpected')}</th>
                    <th className="px-4 py-3 text-right">{t('codRemitted')}</th>
                    <th className="px-4 py-3 text-right">{t('codDiff')}</th>
                    <th className="px-4 py-3 text-left">{t('codTableStatus')}</th>
                    <th className="px-4 py-3 text-left">{t('codActions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {items.map((item) => {
                    const diff = item.expectedAmount - item.remittedAmount;
                    return (
                      <tr key={item.id} className="transition-colors hover:bg-gray-50">
                        <td className="px-4 py-3 text-xs text-gray-700">
                          {courierName(item.courierId)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">
                          {item.date}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-xs font-medium text-gray-800">
                          {formatPrice(item.expectedAmount)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-gray-700">
                          {formatPrice(item.remittedAmount)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-xs">
                          {item.status === 'Confirmed' && diff !== 0 ? (
                            <span className="font-medium text-amber-600">
                              {formatPrice(diff)}
                            </span>
                          ) : (
                            <span className="text-gray-300">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                              item.status === 'Confirmed'
                                ? 'bg-green-100 text-green-700'
                                : 'bg-yellow-100 text-yellow-700'
                            }`}
                          >
                            {item.status === 'Confirmed'
                              ? t('codStatusConfirmed')
                              : t('codStatusPending')}
                          </span>
                          {item.confirmedAt && (
                            <span className="mt-0.5 block text-[10px] text-gray-400">
                              {formatDateTime(item.confirmedAt)}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {item.status === 'Pending' ? (
                            <button
                              onClick={() => openConfirm(item)}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                            >
                              <FiCheck size={13} />
                              {t('codConfirm')}
                            </button>
                          ) : (
                            <span className="text-gray-300">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
            disabled={loading}
          />
        </>
      )}

      {confirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
            <h3 className="text-base font-semibold text-gray-800">{t('codConfirmTitle')}</h3>
            <p className="mt-1 text-xs text-gray-500">
              {courierName(confirmTarget.courierId)} · {confirmTarget.date}
            </p>
            <p className="mt-2 text-sm text-gray-600">
              {t('codExpected')}: <b>{formatPrice(confirmTarget.expectedAmount)}</b>
            </p>

            <label className="mt-4 block text-xs font-medium text-gray-500">
              {t('codConfirmAmount')}
              <input
                type="number"
                min={0}
                value={confirmAmount}
                onChange={(e) => setConfirmAmount(e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setConfirmTarget(null)}
                className="rounded-lg border px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50"
              >
                {t('codCancel')}
              </button>
              <button
                onClick={submitConfirm}
                disabled={confirming}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {t('codConfirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
