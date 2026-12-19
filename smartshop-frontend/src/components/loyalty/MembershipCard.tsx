import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FiAward } from 'react-icons/fi';
import { loyaltyService } from '../../services/loyaltyService';
import type { MembershipStatusDto } from '../../types/loyalty';
import { getApiError } from '../../utils/errorHandler';
import { formatPrice } from '../../utils/formatters';

export function MembershipCard() {
  const { t } = useTranslation('loyalty');
  const [status, setStatus] = useState<MembershipStatusDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    loyaltyService
      .getMembership()
      .then((result) => {
        if (!cancelled) setStatus(result);
      })
      .catch((err) => {
        if (!cancelled) toast.error(getApiError(err, t('loadFailed')));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [t]);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl shadow-sm p-6 animate-pulse">
        <div className="h-5 w-36 bg-gray-100 rounded" />
        <div className="mt-4 h-16 bg-gray-50 rounded-xl" />
      </div>
    );
  }

  if (!status) return null;

  const currentTier = status.tiers.find((tier) => tier.id === status.tierId);
  const currentMin = currentTier?.minSpend ?? 0;
  const nextMin = status.nextTierMinSpend ?? null;
  const progress =
    nextMin === null
      ? 100
      : Math.min(100, Math.max(0, ((status.totalSpend - currentMin) / Math.max(1, nextMin - currentMin)) * 100));

  return (
    <div className="bg-white rounded-2xl shadow-sm p-6">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base font-semibold text-gray-800 flex items-center gap-2">
            <FiAward className="text-amber-500" />
            {t('membershipTitle')}
          </h3>
          <p className="text-xs text-gray-500 mt-1">{t('membershipSubtitle')}</p>
        </div>
        {status.enabled && status.tierName && (
          <span
            className="shrink-0 rounded-full px-3 py-1 text-xs font-semibold"
            style={{
              backgroundColor: status.color ? `${status.color}1a` : '#fff7ed',
              color: status.color ?? '#c2410c',
            }}
          >
            {status.tierName}
          </span>
        )}
      </div>

      {!status.enabled ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          {t('membershipPaused')}
        </div>
      ) : (
        <>
          <div className="flex items-end justify-between mb-2">
            <div>
              <p className="text-2xl font-bold text-gray-900">{formatPrice(status.totalSpend)}</p>
              <p className="text-xs text-gray-500">{t('membershipTotalSpend')}</p>
              <p className="mt-1 text-xs font-medium text-rose-600">
                {t('pointBalance', { count: status.pointBalance })}
              </p>
            </div>
            <p className="text-xs text-gray-500">
              {status.nextTierName
                ? t('spendToNext', {
                    amount: formatPrice(status.spendToNextTier ?? 0),
                    tier: status.nextTierName,
                  })
                : t('membershipMaxTier')}
            </p>
          </div>

          <div className="h-2.5 overflow-hidden rounded-full bg-gray-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {status.tiers.map((tier) => {
              const reached = status.totalSpend >= tier.minSpend;
              return (
                <span
                  key={tier.id}
                  className={[
                    'rounded-full border px-2.5 py-1 text-[11px] font-medium',
                    reached
                      ? 'border-amber-200 bg-amber-50 text-amber-700'
                      : 'border-gray-200 bg-gray-50 text-gray-400',
                  ].join(' ')}
                  title={formatPrice(tier.minSpend)}
                >
                  {tier.name} · {formatPrice(tier.minSpend)}
                </span>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
