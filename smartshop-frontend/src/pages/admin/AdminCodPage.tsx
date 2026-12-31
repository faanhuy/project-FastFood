import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { FiDownload, FiPlay } from 'react-icons/fi';
import {
  AdminDataTable,
  AdminFormDrawer,
  AdminPageLayout,
  AdminRowActions,
  type AdminTableColumn,
} from '../../components/admin/ui';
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
  const { t } = useTranslation(['admin', 'common']);

  const [items, setItems] = useState<CodRemittanceDto[]>([]);
  const [allItems, setAllItems] = useState<CodRemittanceDto[] | null>(null);
  const [columnFilterActive, setColumnFilterActive] = useState(false);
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

  useEffect(() => {
    if (!columnFilterActive) { setAllItems(null); return; }
    let cancelled = false;
    void deliveryService.getCodRemittances({
      date: dateFilter || undefined,
      page: 1,
      pageSize: 1000,
    }).then((result) => {
      if (!cancelled) setAllItems(result.items);
    }).catch(() => {
      if (!cancelled) setAllItems(null);
    });
    return () => { cancelled = true; };
  }, [columnFilterActive, dateFilter, reloadKey]);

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

  const columns: AdminTableColumn<CodRemittanceDto>[] = [
    {
      key: 'courier',
      header: t('codTableCourier'),
      filterType: 'text',
      filterValue: (item) => courierName(item.courierId),
      render: (item) => <span className="text-xs text-gray-700">{courierName(item.courierId)}</span>,
    },
    {
      key: 'date',
      header: t('codTableDate'),
      filterType: 'date',
      filterValue: (item) => item.date,
      render: (item) => <span className="text-xs text-gray-600">{item.date}</span>,
    },
    {
      key: 'expected',
      header: t('codExpected'),
      align: 'right',
      headerClassName: 'text-right',
      filterType: 'number',
      filterValue: (item) => item.expectedAmount,
      render: (item) => (
        <span className="text-xs font-medium text-gray-800">{formatPrice(item.expectedAmount)}</span>
      ),
    },
    {
      key: 'remitted',
      header: t('codRemitted'),
      align: 'right',
      headerClassName: 'text-right',
      filterType: 'number',
      filterValue: (item) => item.remittedAmount,
      render: (item) => (
        <span className="text-xs text-gray-700">{formatPrice(item.remittedAmount)}</span>
      ),
    },
    {
      key: 'diff',
      header: t('codDiff'),
      align: 'right',
      headerClassName: 'text-right',
      filterType: 'number',
      filterValue: (item) => item.expectedAmount - item.remittedAmount,
      render: (item) => {
        const diff = item.expectedAmount - item.remittedAmount;
        return item.status === 'Confirmed' && diff !== 0 ? (
          <span className="text-xs font-medium text-amber-600">{formatPrice(diff)}</span>
        ) : (
          <span className="text-xs text-gray-300">—</span>
        );
      },
    },
    {
      key: 'status',
      header: t('codTableStatus'),
      filterType: 'select',
      filterOptions: [
        { value: 'Pending', label: t('codStatusPending') },
        { value: 'Confirmed', label: t('codStatusConfirmed') },
      ],
      filterValue: (item) => item.status,
      render: (item) => (
        <div>
          <span
            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
              item.status === 'Confirmed'
                ? 'bg-green-100 text-green-700'
                : 'bg-yellow-100 text-yellow-700'
            }`}
          >
            {item.status === 'Confirmed' ? t('codStatusConfirmed') : t('codStatusPending')}
          </span>
          {item.confirmedAt && (
            <span className="mt-0.5 block text-[10px] text-gray-400">
              {formatDateTime(item.confirmedAt)}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: t('codActions'),
      align: 'right',
      headerClassName: 'text-right',
      render: (item) =>
        item.status === 'Pending' ? (
          <AdminRowActions
            actions={[
              {
                label: t('codConfirm'),
                onClick: () => openConfirm(item),
                variant: 'edit',
              },
            ]}
          />
        ) : (
          <span className="text-gray-300">—</span>
        ),
    },
  ];

  return (
    <AdminPageLayout
      title={t('codPageTitle')}
      onRefresh={() => setReloadKey((key) => key + 1)}
      actions={
        <>
          <button
            type="button"
            onClick={runAggregate}
            disabled={busy}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 text-sm font-semibold text-rose-600 transition-colors hover:bg-rose-100 disabled:opacity-60"
          >
            <FiPlay size={14} aria-hidden />
            {t('codRunAggregate')}
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={busy}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-60"
          >
            <FiDownload size={14} aria-hidden />
            {t('codExportCsv')}
          </button>
        </>
      }
    >
      <p className="mb-3 text-xs text-gray-400">{t('codTotalRows', { count: totalCount })}</p>

      <AdminDataTable
        columns={columns}
        data={items}
        allData={allItems ?? undefined}
        onColumnFilterActiveChange={setColumnFilterActive}
        getRowId={(item) => item.id}
        isLoading={loading}
        filters={{
          fields: [
            {
              key: 'date',
              label: t('codFilterDate'),
              type: 'date',
            },
          ],
          values: { date: dateFilter },
          onChange: (key, value) => {
            if (key === 'date') {
              setDateFilter(value);
              setPage(1);
            }
          },
          onReset: () => {
            setDateFilter(todayInputValue());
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
          title: t('codEmpty'),
        }}
      />

      <AdminFormDrawer
        open={Boolean(confirmTarget)}
        onClose={() => {
          if (!confirming) setConfirmTarget(null);
        }}
        onSubmit={(event) => {
          event.preventDefault();
          void submitConfirm();
        }}
        title={t('codConfirmTitle')}
        subtitle={
          confirmTarget ? `${courierName(confirmTarget.courierId)} · ${confirmTarget.date}` : undefined
        }
        saving={confirming}
        submitLabel={t('codConfirm')}
        cancelLabel={t('codCancel')}
        isDirty={Boolean(confirmTarget && confirmAmount !== String(confirmTarget.expectedAmount))}
      >
        {confirmTarget && (
          <>
            <p className="text-sm text-gray-600">
              {t('codExpected')}: <b>{formatPrice(confirmTarget.expectedAmount)}</b>
            </p>
            <label className="block text-xs font-medium text-gray-500">
              {t('codConfirmAmount')}
              <input
                type="number"
                min={0}
                value={confirmAmount}
                onChange={(e) => setConfirmAmount(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-gray-300 px-3 text-sm text-gray-800 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30"
              />
            </label>
          </>
        )}
      </AdminFormDrawer>
    </AdminPageLayout>
  );
}
