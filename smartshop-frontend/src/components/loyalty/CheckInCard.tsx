import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FiCalendar, FiCheck, FiGift } from 'react-icons/fi';
import type { TFunction } from 'i18next';
import { loyaltyService } from '../../services/loyaltyService';
import type { CheckInDayRewardDto, CheckInStatusDto } from '../../types/loyalty';
import { getApiError } from '../../utils/errorHandler';
import { notifyLoyaltyPointsChanged } from '../../utils/loyaltyEvents';

function describeReward(reward: CheckInDayRewardDto, t: TFunction): string {
  const parts: string[] = [];
  if (reward.points > 0) parts.push(t('rewardPoints', { count: reward.points }));
  if (reward.spinTickets > 0) parts.push(t('rewardTickets', { count: reward.spinTickets }));
  if (reward.rewardType === 'Voucher') parts.push(t('rewardVoucher'));
  if (reward.rewardType === 'Product' || reward.rewardType === 'Combo') parts.push(t('rewardProduct'));
  return parts.length > 0 ? parts.join(' + ') : reward.label;
}

export function CheckInCard() {
  const { t } = useTranslation('loyalty');
  const [status, setStatus] = useState<CheckInStatusDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      setStatus(await loyaltyService.getCheckInStatus());
    } catch (err) {
      toast.error(getApiError(err, t('loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCheckIn = async () => {
    setSubmitting(true);
    try {
      const next = await loyaltyService.checkIn();
      setStatus(next);
      notifyLoyaltyPointsChanged();
      toast.success(t('checkInSuccess'));
    } catch (err) {
      toast.error(getApiError(err, t('checkInFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl shadow-sm p-6 animate-pulse">
        <div className="h-5 w-40 bg-gray-100 rounded" />
        <div className="mt-4 h-20 bg-gray-50 rounded-xl" />
      </div>
    );
  }

  if (!status) return null;

  const days = Array.from({ length: status.cycleDays }, (_, index) => index + 1);
  const rewardsByDay = new Map(status.rewards.map((reward) => [reward.dayIndex, reward]));

  return (
    <div className="bg-white rounded-2xl shadow-sm p-6">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base font-semibold text-gray-800 flex items-center gap-2">
            <FiCalendar className="text-rose-500" />
            {t('checkInTitle')}
          </h3>
          <p className="text-xs text-gray-500 mt-1">{t('checkInSubtitle')}</p>
        </div>
        <span className="shrink-0 rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-600">
          {t('checkInStreak', { count: status.currentStreak })}
        </span>
      </div>

      {!status.enabled ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          {t('checkInPaused')}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
            {days.map((day) => {
              const reward = rewardsByDay.get(day);
              const done = day <= status.currentStreak;
              const isNext = !status.checkedInToday && day === status.nextDayIndex;

              return (
                <div
                  key={day}
                  className={[
                    'rounded-xl border p-2.5 text-center transition-colors',
                    done
                      ? 'border-green-200 bg-green-50'
                      : isNext
                        ? 'border-rose-300 bg-rose-50 ring-2 ring-rose-100'
                        : 'border-gray-200 bg-gray-50',
                  ].join(' ')}
                >
                  <p className="text-[11px] font-medium text-gray-500">{t('dayLabel', { day })}</p>
                  <div className="my-1 flex justify-center text-rose-500">
                    {done ? <FiCheck /> : <FiGift />}
                  </div>
                  <p className="text-[11px] leading-tight text-gray-700">
                    {reward ? describeReward(reward, t) : t('noReward')}
                  </p>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleCheckIn}
            disabled={submitting || status.checkedInToday}
            className="w-full rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {status.checkedInToday
              ? t('checkedInToday')
              : submitting
                ? t('checkingIn')
                : t('checkInButton')}
          </button>
        </>
      )}
    </div>
  );
}
