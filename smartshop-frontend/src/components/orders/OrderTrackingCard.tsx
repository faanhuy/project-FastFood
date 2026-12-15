import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FiCopy, FiPhone, FiTruck } from 'react-icons/fi';
import { deliveryService } from '../../services/deliveryService';
import type { ShipmentStatus, ShipmentTracking } from '../../types/delivery';
import { formatDateTime } from '../../utils/formatters';
import { getImageUrl } from '../../utils/imageUrl';

const STATUS_STYLES: Record<ShipmentStatus, string> = {
  Pending: 'bg-gray-100 text-gray-700',
  Assigned: 'bg-blue-100 text-blue-700',
  PickedUp: 'bg-indigo-100 text-indigo-700',
  OutForDelivery: 'bg-amber-100 text-amber-700',
  Delivered: 'bg-green-100 text-green-700',
  Failed: 'bg-red-100 text-red-700',
  ReturnedToStore: 'bg-orange-100 text-orange-700',
  Cancelled: 'bg-gray-200 text-gray-600',
};

/**
 * Card vận đơn trong chi tiết đơn: mã, tài xế, các mốc giao, ảnh bằng chứng.
 * Lỗi tải vận đơn chỉ hiện thông báo trong card, không che nội dung đơn hàng.
 */
export default function OrderTrackingCard({ orderId }: { orderId: string }) {
  const { t } = useTranslation('order');
  const [tracking, setTracking] = useState<ShipmentTracking | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [showEvents, setShowEvents] = useState(false);

  useEffect(() => {
    let cancelled = false;
    deliveryService
      .getMyOrderTracking(orderId)
      .then((data) => {
        if (cancelled) return;
        setTracking(data);
        setFailed(false);
      })
      .catch(() => {
        if (cancelled) return;
        setTracking(null);
        setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [orderId, reloadKey]);

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(t('copied'));
    } catch {
      // Trình duyệt chặn clipboard → không làm gì, mã vẫn hiển thị để chọn tay.
    }
  };

  return (
    <section className="mb-6 rounded-lg border border-rose-100 bg-white p-4">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-800">
        <FiTruck className="text-rose-600" aria-hidden />
        {t('shipmentSection')}
      </h2>

      {loading ? (
        <div className="space-y-2">
          <div className="h-4 w-1/2 animate-pulse rounded bg-gray-100" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-gray-100" />
        </div>
      ) : failed || !tracking ? (
        <div className="flex items-center justify-between gap-3 text-sm text-gray-500">
          <span>{t('shipmentUnavailable')}</span>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setReloadKey((k) => k + 1);
            }}
            className="shrink-0 rounded-md border border-gray-300 px-3 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            {t('common:retry')}
          </button>
        </div>
      ) : (
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold text-gray-900">{tracking.code}</span>
            <button
              type="button"
              onClick={() => handleCopy(tracking.code)}
              aria-label={t('copyCode')}
              className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            >
              <FiCopy size={13} aria-hidden />
            </button>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[tracking.status]}`}>
              {t(`shipmentStatus_${tracking.status}`)}
            </span>
          </div>

          {tracking.courierName && (
            <p className="flex items-center gap-2 text-gray-600">
              <span className="font-medium text-gray-800">{t('courier')}</span>
              {tracking.courierName}
              {tracking.courierPhone && (
                <a href={`tel:${tracking.courierPhone}`} className="flex items-center gap-1 text-rose-600">
                  <FiPhone size={12} aria-hidden />
                  {tracking.courierPhone}
                </a>
              )}
            </p>
          )}

          {tracking.attemptCount > 0 && (
            <p className="text-gray-600">
              <span className="font-medium text-gray-800">{t('attempts')}</span> {tracking.attemptCount}
            </p>
          )}

          {tracking.proofImageUrl && (
            <a
              href={getImageUrl(tracking.proofImageUrl)}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-xs font-semibold text-rose-600 hover:underline"
            >
              {t('proofPhoto')}
            </a>
          )}

          {tracking.events.length > 0 && (
            <div className="border-t border-gray-100 pt-3">
              <button
                type="button"
                onClick={() => setShowEvents((v) => !v)}
                className="text-xs font-semibold text-rose-600 hover:underline"
              >
                {showEvents ? t('hideDetails') : t('viewDetails')}
              </button>
              {showEvents && (
                <ol className="mt-2 space-y-2">
                  {tracking.events.map((event, idx) => (
                    <li key={`${event.occurredAt}-${idx}`} className="flex gap-2 text-xs">
                      <span
                        className="mt-1 h-2 w-2 shrink-0 rounded-full bg-rose-400"
                        aria-hidden
                      />
                      <div>
                        <p className="font-medium text-gray-700">
                          {t(`shipmentStatus_${event.toStatus}`)}
                        </p>
                        {event.note && <p className="text-gray-500">{event.note}</p>}
                        <p className="text-gray-400">{formatDateTime(event.occurredAt)}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
