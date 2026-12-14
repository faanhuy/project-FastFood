import { useTranslation } from 'react-i18next';
import { FiCheckCircle, FiClock, FiRotateCcw } from 'react-icons/fi';
import type { ShipmentDetail } from '../../types/delivery';
import { formatDateTime } from '../../utils/format';

export default function ShipmentInfoCard({ shipment }: { shipment: ShipmentDetail }) {
  const { t } = useTranslation('driver');

  return (
    <div className="rounded-2xl bg-white p-4 text-sm shadow-card ring-1 ring-border">
      <dl className="divide-y divide-border">
        <div className="flex justify-between gap-4 py-2 first:pt-0 last:pb-0">
          <dt className="text-text-muted">{t('orderCode')}</dt>
          <dd className="font-mono text-text">{shipment.orderId.slice(0, 8).toUpperCase()}</dd>
        </div>
        <div className="flex justify-between gap-4 py-2 first:pt-0 last:pb-0">
          <dt className="flex items-center gap-1.5 text-text-muted">
            <FiRotateCcw size={12} aria-hidden /> {t('attempts')}
          </dt>
          <dd className="text-text">{shipment.attemptCount}</dd>
        </div>
        <div className="flex justify-between gap-4 py-2 first:pt-0 last:pb-0">
          <dt className="flex items-center gap-1.5 text-text-muted">
            <FiClock size={12} aria-hidden /> {t('createdAt')}
          </dt>
          <dd className="text-text">{formatDateTime(shipment.createdAt)}</dd>
        </div>
        <div className="flex justify-between gap-4 py-2 first:pt-0 last:pb-0">
          <dt className="flex items-center gap-1.5 text-text-muted">
            <FiCheckCircle size={12} aria-hidden /> {t('deliveredAt')}
          </dt>
          <dd className="text-text">{formatDateTime(shipment.deliveredAt)}</dd>
        </div>
      </dl>
    </div>
  );
}
