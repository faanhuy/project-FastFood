import { useTranslation } from 'react-i18next';
import { formatPrice } from '../../utils/format';

interface CodSummaryCardProps {
  expected: number;
  collected: number;
}

export default function CodSummaryCard({ expected, collected }: CodSummaryCardProps) {
  const { t } = useTranslation('driver');
  const progress = expected > 0 ? Math.min(100, Math.round((collected / expected) * 100)) : 0;
  const outstanding = Math.max(expected - collected, 0);

  return (
    <div className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-border">
      <div className="flex items-center justify-between">
        <span className="text-sm text-text-muted">{t('codExpected')}</span>
        <span className="text-base font-bold text-primary">{formatPrice(expected)}</span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-muted ring-1 ring-border">
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${progress}%` }}
        />
      </div>
      <div className="mt-2 flex items-center justify-between text-xs">
        <span className="text-text-muted">{t('codCollected')}</span>
        <span className="font-medium text-text">{formatPrice(collected)}</span>
      </div>
      {outstanding > 0 && (
        <p className="mt-1 text-right text-xs font-medium text-amber-600">
          {t('codShortageAmount', { amount: formatPrice(outstanding) })}
        </p>
      )}
    </div>
  );
}
