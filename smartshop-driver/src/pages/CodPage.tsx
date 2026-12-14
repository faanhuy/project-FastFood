import { useTranslation } from 'react-i18next';
import { FiAlertCircle, FiDollarSign, FiRefreshCw } from 'react-icons/fi';
import { formatDateTime, formatPrice } from '../utils/format';
import { useShipmentList } from '../hooks/useShipmentList';

const PAGE_SIZE = 100;

/**
 * Tổng COD đã thu từ các đơn đã giao. Đối soát theo ngày / nộp tiền thuộc bước
 * CodRemittance (SHIP-16), nên ở đây chỉ tổng hợp từ danh sách đơn của tài xế.
 */
export default function CodPage() {
  const { t } = useTranslation('driver');
  const { items, loading, error, refresh } = useShipmentList({
    status: 'Delivered',
    pageSize: PAGE_SIZE,
  });

  const totalCollected = items.reduce((sum, item) => sum + item.codCollected, 0);
  const totalExpected = items.reduce((sum, item) => sum + item.codExpected, 0);
  const shortage = Math.max(totalExpected - totalCollected, 0);
  const progress =
    totalExpected > 0 ? Math.min(100, Math.round((totalCollected / totalExpected) * 100)) : 0;

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-text">{t('codTitle')}</h2>
          <p className="mt-0.5 text-xs text-text-muted">
            {t('codOrders', { count: items.length })}
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          aria-label={t('refresh')}
          className="flex size-10 items-center justify-center rounded-full bg-white text-text-muted ring-1 ring-border transition-colors active:bg-surface-muted disabled:opacity-60"
        >
          <FiRefreshCw size={17} className={loading ? 'animate-spin' : ''} aria-hidden />
        </button>
      </div>

      <div className="rounded-2xl bg-gradient-to-br from-primary to-teal-800 p-4 text-on-primary shadow-card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs text-white/80">{t('codTotal')}</p>
            <p className="mt-1 text-2xl font-bold tracking-tight">
              {formatPrice(totalCollected)}
            </p>
          </div>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/15">
            <FiDollarSign size={20} aria-hidden />
          </span>
        </div>

        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/20">
          <div className="h-full rounded-full bg-white transition-all" style={{ width: `${progress}%` }} />
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-white/15 pt-3 text-sm">
          <div>
            <p className="text-xs text-white/70">{t('codExpectedTotal')}</p>
            <p className="font-semibold">{formatPrice(totalExpected)}</p>
          </div>
          <div>
            <p className="text-xs text-white/70">{t('codShortage')}</p>
            <p className={`font-semibold ${shortage > 0 ? 'text-amber-200' : ''}`}>
              {formatPrice(shortage)}
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-white ring-1 ring-border" />
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-white py-12 text-text-muted ring-1 ring-border">
          <FiAlertCircle size={32} aria-hidden />
          <p className="text-sm">{t('loadFailed')}</p>
          <button
            onClick={refresh}
            className="rounded-full bg-primary-soft px-4 py-2 text-sm font-semibold text-primary ring-1 ring-primary/20"
          >
            {t('retryLoad')}
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl bg-white py-12 text-text-muted ring-1 ring-border">
          <FiDollarSign size={32} aria-hidden />
          <p className="text-sm">{t('codEmpty')}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const diff = item.codExpected - item.codCollected;
            return (
              <li key={item.id} className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-border">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-text">{item.code}</span>
                  <span className="text-sm font-semibold text-primary">
                    {formatPrice(item.codCollected)}
                  </span>
                </div>
                <p className="mt-1 text-sm text-text">{item.recipientName}</p>
                <p className="text-xs text-text-muted">
                  {item.recipientPhone} · {formatDateTime(item.createdAt)}
                </p>

                <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2 text-xs text-text-muted">
                  <span>
                    {t('codExpected')}: {formatPrice(item.codExpected)}
                  </span>
                  {diff > 0 ? (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-700 ring-1 ring-amber-200">
                      {t('codShortageAmount', { amount: formatPrice(diff) })}
                    </span>
                  ) : (
                    <span className="rounded-full bg-green-50 px-2 py-0.5 font-medium text-green-700 ring-1 ring-green-200">
                      {t('codMatched')}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
