import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FiCalendar, FiCheck, FiZap } from 'react-icons/fi';
import { FaCoins, FaGift, FaStar, FaTicketAlt } from 'react-icons/fa';
import type { TFunction } from 'i18next';
import { loyaltyService } from '../../services/loyaltyService';
import type { CheckInDayRewardDto, CheckInStatusDto } from '../../types/loyalty';
import { getApiError } from '../../utils/errorHandler';
import { notifyLoyaltyPointsChanged } from '../../utils/loyaltyEvents';
import {
  CHECK_IN_SPAN_3,
  CHECK_IN_SPAN_4,
  CHECK_IN_STATE_STYLE,
  getCheckInSpans,
} from './checkInConfig';
import { RewardPopup } from './RewardPopup';

function describeReward(reward: CheckInDayRewardDto, t: TFunction): string {
  const parts: string[] = [];
  if (reward.points > 0) parts.push(t('rewardPoints', { count: reward.points }));
  if (reward.spinTickets > 0) parts.push(t('rewardTickets', { count: reward.spinTickets }));
  if (reward.rewardType === 'Voucher') parts.push(t('rewardVoucher'));
  if (reward.rewardType === 'Product' || reward.rewardType === 'Combo') parts.push(t('rewardProduct'));
  return parts.length > 0 ? parts.join(' + ') : reward.label;
}

/** Thời điểm nhận quà tiếp theo: ưu tiên field API, fallback từ lastCheckInDate (+1 ngày). */
function getNextCheckInTime(status: CheckInStatusDto): Date | null {
  if (status.nextCheckInAt) {
    const d = new Date(status.nextCheckInAt);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (!status.lastCheckInDate) return null;
  const last = new Date(status.lastCheckInDate);
  if (Number.isNaN(last.getTime())) return null;
  const next = new Date(last);
  next.setDate(next.getDate() + 1);
  return next;
}

function useNextCheckInText(status: CheckInStatusDto | null, t: TFunction): string | null {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!status?.checkedInToday || !getNextCheckInTime(status)) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [status]);

  if (!status?.checkedInToday) return null;
  const next = getNextCheckInTime(status);
  if (!next) return null;
  const diff = next.getTime() - now;
  if (diff <= 0) return t('checkInNextReady', { defaultValue: 'Bạn có thể điểm danh lại ngay bây giờ.' });

  const totalMinutes = Math.ceil(diff / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const duration =
    hours > 0
      ? t('checkInDurationHoursMinutes', { hours, minutes, defaultValue: `${hours} giờ ${minutes} phút` })
      : t('checkInDurationMinutes', { minutes: Math.max(1, minutes), defaultValue: `${Math.max(1, minutes)} phút` });
  return t('checkInNextIn', { time: duration, defaultValue: `Lần kế tiếp sau ${duration}` });
}

function ConfettiBurst() {
  const pieces = [
    { left: '12%', delay: '0ms', color: 'bg-rose-400' },
    { left: '28%', delay: '40ms', color: 'bg-amber-400' },
    { left: '44%', delay: '80ms', color: 'bg-rose-500' },
    { left: '60%', delay: '20ms', color: 'bg-amber-300' },
    { left: '76%', delay: '60ms', color: 'bg-rose-300' },
    { left: '88%', delay: '100ms', color: 'bg-amber-500' },
  ];

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl" aria-hidden="true">
      {pieces.map((piece, idx) => (
        <span
          key={idx}
          className={`absolute top-2 h-2.5 w-1.5 rounded-sm ${piece.color} motion-safe:animate-[loyalty-confetti_900ms_ease-out_forwards] motion-reduce:hidden`}
          style={{ left: piece.left, animationDelay: piece.delay }}
        />
      ))}
    </div>
  );
}

/** Icon minh họa theo loại phần thưởng: đồng xu vàng, cuống vé, hộp quà */
function getRewardVisual(reward?: CheckInDayRewardDto) {
  const type = reward?.rewardType;
  const points = reward?.points ?? 0;
  const tickets = reward?.spinTickets ?? 0;

  if (type === 'SpinTicket' || (tickets > 0 && points === 0)) {
    return {
      icon: <FaTicketAlt size={22} aria-hidden="true" />,
      badge: 'bg-gradient-to-br from-rose-500 to-red-600 text-white',
    };
  }
  if (type === 'Voucher' || type === 'Product' || type === 'Combo') {
    return {
      icon: <FaGift size={22} aria-hidden="true" />,
      badge: 'bg-gradient-to-br from-rose-400 via-orange-500 to-amber-400 text-white',
    };
  }
  if (type === 'Points' || points > 0) {
    return {
      icon: <FaCoins size={22} aria-hidden="true" />,
      badge: 'bg-gradient-to-br from-amber-300 to-yellow-500 text-amber-900',
    };
  }
  return {
    icon: <FaStar size={22} aria-hidden="true" />,
    badge: 'bg-gradient-to-br from-slate-200 to-slate-300 text-slate-600',
  };
}

/** Vị trí cố định cho Ngày 1–6 trên lưới desktop 4 cột (3 cột đầu, 2 hàng) */
const DESKTOP_CELL_POS = [
  'md:col-start-1 md:row-start-1',
  'md:col-start-2 md:row-start-1',
  'md:col-start-3 md:row-start-1',
  'md:col-start-1 md:row-start-2',
  'md:col-start-2 md:row-start-2',
  'md:col-start-3 md:row-start-2',
] as const;

export function CheckInCard() {
  const { t } = useTranslation('loyalty');
  const [status, setStatus] = useState<CheckInStatusDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [claimedDay, setClaimedDay] = useState<number | null>(null);
  const [showCelebration, setShowCelebration] = useState(false);
  const [celebrationReward, setCelebrationReward] = useState<string | null>(null);
  const celebrationTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (celebrationTimer.current !== null) window.clearTimeout(celebrationTimer.current);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setStatus(await loyaltyService.getCheckInStatus());
    } catch (err) {
      setError(getApiError(err, t('loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCheckIn = async () => {
    if (submitting || !status || status.checkedInToday) return;
    const dayToClaim = status.nextDayIndex;
    setSubmitting(true);
    setCelebrationReward(null);
    try {
      const next = await loyaltyService.checkIn();
      setStatus(next);
      setClaimedDay(dayToClaim);
      const claimed = next.rewards.find((reward) => reward.dayIndex === dayToClaim);
      setCelebrationReward(claimed ? describeReward(claimed, t) : t('checkInSuccess'));
      setShowCelebration(true);
      if (celebrationTimer.current !== null) window.clearTimeout(celebrationTimer.current);
      celebrationTimer.current = window.setTimeout(() => setShowCelebration(false), 1400);
      notifyLoyaltyPointsChanged();
      toast.success(t('checkInSuccess'));
    } catch (err) {
      toast.error(getApiError(err, t('checkInFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  const progress = useMemo(() => {
    if (!status || status.cycleDays <= 0) return 0;
    return Math.min(100, Math.round((Math.min(status.currentStreak, status.cycleDays) / status.cycleDays) * 100));
  }, [status]);

  const nextCheckInText = useNextCheckInText(status, t);

  if (loading) {
    return (
      <div className="rounded-3xl border-2 border-white bg-white/90 p-3.5 shadow-[0_12px_32px_-18px_rgba(244,63,94,0.35)] sm:p-5">
        <div className="h-5 w-44 animate-pulse rounded bg-rose-50" />
        <div className="mt-4 h-2.5 w-full animate-pulse rounded-full bg-rose-50" />
        <div className="mt-4 grid grid-cols-3 gap-2 md:grid-cols-4 md:grid-rows-2 md:gap-2.5">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-rose-50/70" />
          ))}
          <div className="col-span-3 h-28 animate-pulse rounded-2xl bg-rose-50/70 md:col-start-4 md:row-start-1 md:row-span-2 md:h-auto" />
        </div>
        <div className="mt-4 h-12 animate-pulse rounded-xl bg-rose-100/70" />
      </div>
    );
  }

  if (error && !status) {
    return (
      <div className="rounded-3xl border-2 border-white bg-white/90 p-3.5 shadow-[0_12px_32px_-18px_rgba(244,63,94,0.35)] sm:p-5">
        <div className="flex items-start gap-3 rounded-2xl border border-rose-100 bg-rose-50/60 px-4 py-3 text-sm text-text-muted">
          <FiCalendar className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-medium text-text">{t('checkInTitle')}</p>
            <p className="mt-1">{error}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-white px-4 py-2 text-sm font-semibold text-primary ring-1 ring-rose-200 transition hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t('retry', { ns: 'common', defaultValue: 'Thử lại' })}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!status) return null;

  const cycleDays = Math.max(1, status.cycleDays);
  const days = Array.from({ length: cycleDays }, (_, index) => index + 1);
  const rewardsByDay = new Map(status.rewards.map((reward) => [reward.dayIndex, reward]));
  const nextRewardText = status.nextReward ? describeReward(status.nextReward, t) : null;
  const { mobileSpan, desktopSpan, isFinalGift } = getCheckInSpans(cycleDays);
  const isSevenLayout = cycleDays === 7;

  return (
    <div className="relative rounded-3xl border-2 border-white bg-white/90 p-3.5 shadow-[0_12px_32px_-18px_rgba(244,63,94,0.35)] sm:p-5 md:grid md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] md:items-start md:gap-x-6 md:gap-y-4">
      {showCelebration && <ConfettiBurst />}

      {/* Cột trái trên desktop: thông tin chuỗi + tiến độ */}
      <div className="min-w-0 md:col-start-1 md:row-start-1">
        <h3 className="flex items-center gap-2 text-sm font-bold text-text sm:text-base">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-amber-400 text-white shadow-sm">
            <FiCalendar size={16} aria-hidden="true" />
          </span>
          <span className="whitespace-nowrap">{t('checkInTitle')}</span>
        </h3>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-gradient-to-r from-amber-50 to-rose-50/60 px-3 py-2 ring-1 ring-amber-100 md:bg-none md:px-0 md:py-0 md:ring-0">
          <p className="min-w-0 text-xs leading-relaxed text-text-muted">{t('checkInSubtitle')}</p>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200 sm:text-xs">
            <FiZap size={12} aria-hidden="true" />
            {t('checkInStreak', { count: status.currentStreak })}
          </span>
        </div>

        <div className="mt-4 md:mt-5">
          <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px] font-medium text-text-muted">
            <span>
              {t('checkInProgress', { current: Math.min(status.currentStreak, cycleDays), total: cycleDays, defaultValue: `Tiến độ: ${Math.min(status.currentStreak, cycleDays)}/${cycleDays}` })} ({progress}%)
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-rose-100 ring-1 ring-white">
            <div
              className="h-full rounded-full bg-gradient-to-r from-rose-500 via-rose-400 to-amber-400 transition-[width] duration-500 motion-reduce:transition-none"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>

      {!status.enabled ? (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 md:col-span-2">
          {t('checkInPaused')}
        </div>
      ) : (
        <>
          {/* Cột phải trên desktop: lưới các mốc ngày */}
          <div className={`mt-4 grid grid-cols-3 gap-2 md:col-start-2 md:row-start-1 md:row-span-2 md:mt-0 md:grid-cols-4 md:gap-2.5 ${isSevenLayout ? 'md:grid-rows-2' : ''}`}>
            {days.map((day) => {
              const reward = rewardsByDay.get(day);
              const done = day <= status.currentStreak;
              const isToday = !status.checkedInToday && day === status.nextDayIndex;
              const isNext = status.checkedInToday ? day === status.nextDayIndex : false;
              const isFinal = day === cycleDays && isFinalGift;
              const isClaimedNow = claimedDay === day && showCelebration;
              const rewardText = reward ? describeReward(reward, t) : t('noReward');
              const visual = getRewardVisual(reward);
              const desktopPos = isSevenLayout && day <= 6 ? DESKTOP_CELL_POS[day - 1] : '';
              const stateStyle = done
                ? CHECK_IN_STATE_STYLE.done
                : isToday
                  ? CHECK_IN_STATE_STYLE.today
                  : isNext
                    ? CHECK_IN_STATE_STYLE.next
                    : CHECK_IN_STATE_STYLE.locked;

              if (isFinal) {
                const finalSpan = isSevenLayout
                  ? 'col-span-3 md:col-start-4 md:row-start-1 md:row-span-2'
                  : `${CHECK_IN_SPAN_3[mobileSpan]} ${CHECK_IN_SPAN_4[desktopSpan]}`;
                return (
                  <div
                    key={day}
                    className={[
                      'relative flex items-center gap-3 overflow-hidden rounded-2xl border-2 border-amber-400 bg-gradient-to-br from-amber-400 via-orange-400 to-rose-400 p-3 text-left text-white shadow-lg transition-all sm:p-4 md:flex-col md:justify-center md:text-center',
                      finalSpan,
                      isClaimedNow ? 'checkin-stamp' : '',
                    ].join(' ')}
                  >
                    <div className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-white/20 blur-2xl" aria-hidden="true" />
                    {done && (
                      <span className="absolute right-2 top-2 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white shadow ring-2 ring-white" aria-hidden="true">
                        <FiCheck size={13} />
                      </span>
                    )}
                    <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/25 text-white shadow-lg ring-2 ring-white/60 md:h-16 md:w-16" aria-hidden="true">
                      <FaGift size={26} />
                    </span>
                    <div className="relative min-w-0 flex-1 md:flex-none">
                      <div className="flex flex-wrap items-center gap-1.5 md:justify-center">
                        <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-orange-700">
                          {t('dayLabel', { day })}
                        </span>
                        {isToday && (
                          <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-white">
                            {t('todayLabel', { defaultValue: 'Hôm nay' })}
                          </span>
                        )}
                        {isNext && (
                          <span className="rounded-full bg-amber-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            {t('nextDayLabel', { defaultValue: 'Ngày mai' })}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm font-extrabold leading-tight md:text-base">
                        {t('bigGiftLabel', { defaultValue: 'Quà lớn cuối chu kỳ' })}
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-white/95">{rewardText}</p>
                    </div>

                    {isClaimedNow && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
                        <span className="rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold text-primary shadow-lg ring-1 ring-rose-100 motion-safe:animate-[loyalty-float-up_1100ms_ease-out_forwards] motion-reduce:hidden">
                          + {rewardText}
                        </span>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <div
                  key={day}
                  className={[
                    'relative flex min-h-[124px] flex-col items-center justify-between gap-1 rounded-2xl border-2 p-2 text-center shadow-sm transition-all sm:p-2.5',
                    desktopPos,
                    stateStyle,
                    isToday || isNext ? 'pt-4' : '',
                    isClaimedNow ? 'checkin-stamp' : '',
                  ].join(' ')}
                >
                  {/* Badge dấu tích khi đã nhận */}
                  {done && (
                    <span className="absolute -right-1.5 -top-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white shadow ring-2 ring-white" aria-hidden="true">
                      <FiCheck size={13} />
                    </span>
                  )}
                  {(isToday || isNext) && (
                    <span className={`absolute left-1.5 top-1.5 z-10 rounded-full px-1.5 py-0.5 text-[9px] font-bold text-white shadow-sm ${isToday ? 'bg-primary' : 'bg-amber-500'}`}>
                      {isToday ? t('todayLabel', { defaultValue: 'Hôm nay' }) : t('nextDayLabel', { defaultValue: 'Ngày mai' })}
                    </span>
                  )}

                  {/* Icon phần thưởng lớn, sắc nét */}
                  <span className={`flex h-11 w-11 items-center justify-center rounded-full shadow-sm ring-2 ring-white ${visual.badge}`} aria-hidden="true">
                    {visual.icon}
                  </span>

                  {/* Số lượng/tên phần thưởng in đậm */}
                  <p className={`line-clamp-2 px-0.5 text-[11px] font-bold leading-tight ${done ? 'text-emerald-700' : isToday ? 'text-primary' : isNext ? 'text-amber-700' : 'text-text'}`}>
                    {rewardText}
                  </p>

                  {/* Dải nhãn tên ngày ở đáy thẻ */}
                  <span className={`w-full rounded-lg px-1 py-1 text-[10px] font-semibold ${done ? 'bg-emerald-100/80 text-emerald-700' : isToday || isNext ? 'bg-amber-100 text-amber-800' : 'bg-white/80 text-slate-500'}`}>
                    {t('dayLabel', { day })}
                  </span>

                  {isClaimedNow && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
                      <span className="rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold text-primary shadow-lg ring-1 ring-rose-100 motion-safe:animate-[loyalty-float-up_1100ms_ease-out_forwards] motion-reduce:hidden">
                        + {rewardText}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* CTA + gợi ý: dính đáy trên mobile, nằm cột trái trên desktop */}
          <div className="loyalty-sticky-cta -mx-3.5 mt-4 px-3.5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] md:mx-0 md:col-start-1 md:row-start-2 md:px-0 md:pt-0 md:pb-0">
            <div className="space-y-2">
              {status.checkedInToday && (
                <p className="text-center text-xs text-text-muted md:text-left">
                  {nextCheckInText ?? t('nextCheckInHint', { defaultValue: 'Bạn đã nhận quà hôm nay. Quay lại ngày mai để tiếp tục chuỗi ngày.' })}
                </p>
              )}
              {!status.checkedInToday && nextRewardText && (
                <p className="text-center text-xs text-text-muted md:text-left">
                  {t('nextRewardHint', { reward: nextRewardText, defaultValue: `Quà tiếp theo: ${nextRewardText}` })}
                </p>
              )}
              <button
                type="button"
                onClick={handleCheckIn}
                disabled={submitting || status.checkedInToday}
                className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-600 via-rose-500 to-amber-500 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-rose-900/15 transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:from-stone-200 disabled:via-stone-200 disabled:to-stone-200 disabled:text-stone-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
              >
                {status.checkedInToday
                  ? t('checkedInToday')
                  : submitting
                    ? t('checkingIn')
                    : t('checkInButton')}
              </button>
            </div>
          </div>
        </>
      )}

      <RewardPopup
        open={celebrationReward !== null}
        title={t('checkInSuccess')}
        subtitle={t('rewardPopupSubtitle', { defaultValue: 'Phần thưởng đã được thêm vào tài khoản của bạn.' })}
        details={celebrationReward ? [celebrationReward] : undefined}
        onClose={() => setCelebrationReward(null)}
      />
    </div>
  );
}
