import { useTranslation } from 'react-i18next';
import { FiAlertTriangle, FiCheck } from 'react-icons/fi';
import type { ShipmentStatus } from '../../types/delivery';
import { DELIVERY_FLOW, MAX_DELIVERY_ATTEMPTS } from '../../utils/shipmentFlow';

interface DeliveryProgressProps {
  status: ShipmentStatus;
  attemptCount: number;
}

export default function DeliveryProgress({ status, attemptCount }: DeliveryProgressProps) {
  const { t } = useTranslation('driver');
  const flowIndex = DELIVERY_FLOW.indexOf(status);

  if (flowIndex < 0) {
    const isFailed = status === 'Failed';
    return (
      <div
        className={`flex items-start gap-2 rounded-2xl p-4 text-sm ring-1 ${
          isFailed
            ? 'bg-red-50 text-red-700 ring-red-200'
            : 'bg-orange-50 text-orange-700 ring-orange-200'
        }`}
      >
        <FiAlertTriangle className="mt-0.5 shrink-0" aria-hidden />
        <div>
          <p className="font-semibold">{t(`status.${status}`)}</p>
          <p className="mt-0.5 text-xs opacity-80">
            {t('actionAttempts', { count: attemptCount, max: MAX_DELIVERY_ATTEMPTS })}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-border">
      <p className="mb-3 text-xs font-medium text-text-muted">{t('deliveryProgress')}</p>
      <div className="grid grid-cols-4 gap-1">
        {DELIVERY_FLOW.map((step, i) => {
          const done = i <= flowIndex;
          return (
            <div key={step} className="flex flex-col items-center gap-1">
              <div className="flex w-full items-center">
                <span
                  className={`h-0.5 flex-1 ${
                    i === 0 ? 'invisible' : i <= flowIndex ? 'bg-primary' : 'bg-border'
                  }`}
                />
                <span
                  className={`flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                    done
                      ? 'bg-primary text-on-primary'
                      : 'bg-white text-text-muted ring-1 ring-border'
                  }`}
                >
                  {done ? <FiCheck size={12} aria-hidden /> : i + 1}
                </span>
                <span
                  className={`h-0.5 flex-1 ${
                    i === DELIVERY_FLOW.length - 1
                      ? 'invisible'
                      : i < flowIndex
                        ? 'bg-primary'
                        : 'bg-border'
                  }`}
                />
              </div>
              <span
                className={`text-center text-[10px] leading-tight ${
                  done ? 'font-medium text-text' : 'text-text-muted'
                }`}
              >
                {t(`status.${step}`)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
