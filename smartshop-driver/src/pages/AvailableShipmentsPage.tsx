import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import {
  FiAlertCircle,
  FiClock,
  FiInbox,
  FiMapPin,
  FiRefreshCw,
  FiUser,
} from 'react-icons/fi';
import { deliveryService } from '../services/deliveryService';
import type { AvailableShipmentDto } from '../types/delivery';
import { getApiErrorMessage } from '../utils/apiError';
import { fullAddress } from '../utils/address';
import { formatPrice } from '../utils/format';

const PAGE_SIZE = 20;

// Màu hạn SLA: đỏ khi sắp hết (<=5 phút), hổ phách khi gấp (<=10 phút).
function remainingBadgeClass(minutes: number): string {
  if (minutes <= 5) return 'bg-red-50 text-red-700 ring-red-200';
  if (minutes <= 10) return 'bg-amber-50 text-amber-700 ring-amber-200';
  return 'bg-primary-soft text-primary ring-primary/20';
}

function isConflict(err: unknown): boolean {
  return (err as { response?: { status?: number } })?.response?.status === 409;
}

export default function AvailableShipmentsPage() {
  const { t } = useTranslation('driver');
  const navigate = useNavigate();

  const [items, setItems] = useState<AvailableShipmentDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [claimingId, setClaimingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      setLoading(true);
      setError(false);
      try {
        const result = await deliveryService.getAvailableShipments({
          page: 1,
          pageSize: PAGE_SIZE,
        });
        if (cancelled) return;
        setItems(result.items);
        setTotalCount(result.totalCount);
      } catch (err) {
        if (cancelled) return;
        toast.error(getApiErrorMessage(err, t('loadFailed')));
        setItems([]);
        setTotalCount(0);
        setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [t, reloadKey]);

  const refresh = useCallback(() => setReloadKey((key) => key + 1), []);

  const claim = async (shipment: AvailableShipmentDto) => {
    if (claimingId) return;
    setClaimingId(shipment.id);
    try {
      await deliveryService.claimShipment(shipment.id);
      toast.success(t('claimSuccess'));
      navigate(`/shipments/${shipment.id}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, t('claimFailed')));
      // 409: đơn đã bị nhận hoặc hết hạn → bỏ khỏi chợ đơn để không bấm lại.
      if (isConflict(err)) {
        setItems((prev) => prev.filter((item) => item.id !== shipment.id));
        setTotalCount((count) => Math.max(count - 1, 0));
      }
    } finally {
      setClaimingId(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-text">{t('availableTitle')}</h2>
          <p className="mt-0.5 text-xs text-text-muted">
            {t('availableCount', { total: totalCount })}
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

      <p className="text-xs text-text-muted">{t('availableSubtitle')}</p>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-40 animate-pulse rounded-2xl bg-white ring-1 ring-border" />
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-white py-12 text-text-muted ring-1 ring-border">
          <FiAlertCircle size={32} aria-hidden />
          <p className="text-sm">{t('loadFailed')}</p>
          <button
            onClick={refresh}
            className="min-h-11 rounded-full bg-primary-soft px-4 text-sm font-semibold text-primary ring-1 ring-primary/20"
          >
            {t('availableRetry')}
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl bg-white py-12 text-text-muted ring-1 ring-border">
          <FiInbox size={32} aria-hidden />
          <p className="text-sm">{t('availableEmpty')}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const claiming = claimingId === item.id;
            return (
              <li key={item.id} className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-border">
                <div className="flex items-start justify-between gap-2">
                  <p className="truncate font-mono text-sm font-semibold text-text">
                    {item.code}
                  </p>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${remainingBadgeClass(item.remainingMinutes)}`}
                  >
                    <FiClock size={12} aria-hidden />
                    {t('remainingMinutes', { count: item.remainingMinutes })}
                  </span>
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                    <FiUser size={14} aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-text">
                      {item.recipientName}
                    </p>
                    <p className="text-xs text-text-muted">{item.recipientPhone}</p>
                  </div>
                </div>

                <p className="mt-2 flex items-start gap-1.5 text-xs text-text-muted">
                  <FiMapPin size={12} className="mt-0.5 shrink-0" aria-hidden />
                  <span className="line-clamp-2">
                    {fullAddress([item.addressLine, item.wardName, item.provinceName])}
                  </span>
                </p>

                <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3">
                  <span className="text-sm font-semibold text-primary">
                    {t('availableCod', { amount: formatPrice(item.codExpected) })}
                  </span>
                  <button
                    type="button"
                    onClick={() => void claim(item)}
                    disabled={claimingId !== null}
                    className="inline-flex min-h-11 min-w-24 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary transition-colors active:bg-primary/90 disabled:opacity-60"
                  >
                    {claiming && (
                      <FiRefreshCw size={14} className="animate-spin" aria-hidden />
                    )}
                    {claiming ? t('claiming') : t('claim')}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
