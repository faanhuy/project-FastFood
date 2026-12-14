import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { FiAlertTriangle, FiArrowLeft } from 'react-icons/fi';
import { deliveryService } from '../services/deliveryService';
import type { ShipmentDetail } from '../types/delivery';
import { STATUS_BADGE } from '../utils/shipmentStatus';
import { getApiErrorMessage } from '../utils/apiError';
import { fullAddress } from '../utils/address';
import DeliveryProgress from '../components/shipment/DeliveryProgress';
import RecipientCard from '../components/shipment/RecipientCard';
import ShipmentActionsCard from '../components/shipment/ShipmentActionsCard';
import CodSummaryCard from '../components/shipment/CodSummaryCard';
import ShipmentInfoCard from '../components/shipment/ShipmentInfoCard';

export default function ShipmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation('driver');
  const [shipment, setShipment] = useState<ShipmentDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    const run = async () => {
      try {
        const result = await deliveryService.getMyShipment(id);
        if (!cancelled) setShipment(result);
      } catch (err) {
        if (cancelled) return;
        toast.error(getApiErrorMessage(err, t('loadFailed')));
        setShipment(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [id, t]);

  if (loading) {
    return <div className="h-40 animate-pulse rounded-2xl bg-white ring-1 ring-border" />;
  }

  if (!shipment) {
    return (
      <div className="space-y-4 text-center text-text-muted">
        <p className="py-10 text-sm">{t('shipmentNotFound')}</p>
        <Link to="/" className="text-sm font-medium text-primary">
          {t('backToList')}
        </Link>
      </div>
    );
  }

  const address = fullAddress([
    shipment.addressLine,
    shipment.wardName,
    shipment.provinceName,
  ]);

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2">
        <Link
          to="/"
          aria-label={t('back')}
          className="flex size-9 items-center justify-center rounded-full bg-white text-text-muted ring-1 ring-border"
        >
          <FiArrowLeft size={18} aria-hidden />
        </Link>
        <h2 className="truncate font-mono text-base font-semibold text-text">{shipment.code}</h2>
        <span
          className={`ml-auto shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_BADGE[shipment.status]}`}
        >
          {t(`status.${shipment.status}`)}
        </span>
      </div>

      <DeliveryProgress status={shipment.status} attemptCount={shipment.attemptCount} />

      <RecipientCard
        name={shipment.recipientName}
        phone={shipment.recipientPhone}
        address={address}
      />

      <ShipmentActionsCard shipment={shipment} onUpdated={setShipment} />

      <CodSummaryCard expected={shipment.codExpected} collected={shipment.codCollected} />

      <ShipmentInfoCard shipment={shipment} />

      <Link
        to={`/feedback?shipmentId=${shipment.id}`}
        className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-white text-sm font-medium text-text-muted shadow-card ring-1 ring-border active:bg-surface-muted"
      >
        <FiAlertTriangle aria-hidden />
        {t('reportIssue')}
      </Link>
    </section>
  );
}
