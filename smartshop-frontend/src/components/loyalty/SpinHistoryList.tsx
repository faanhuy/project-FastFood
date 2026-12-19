import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FiChevronDown, FiClock, FiGift } from 'react-icons/fi';
import { loyaltyService } from '../../services/loyaltyService';
import type { SpinHistoryDto } from '../../types/loyalty';
import { getApiError } from '../../utils/errorHandler';

const PAGE_SIZE = 6;

interface Props {
  /** Tăng sau mỗi lượt quay để danh sách đang mở tự tải lại. */
  refreshToken?: number;
}

/** Lịch sử quay của khách: mở mới tải, xem thêm theo trang. */
export function SpinHistoryList({ refreshToken = 0 }: Props) {
  const { t } = useTranslation('loyalty');
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<SpinHistoryDto[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  const load = useCallback(
    async (nextPage: number, reset: boolean) => {
      setLoading(true);
      try {
        const result = await loyaltyService.getSpinHistory(nextPage, PAGE_SIZE);
        setItems((current) => (reset ? result.items : [...current, ...result.items]));
        setTotal(result.totalCount);
        setPage(nextPage);
      } catch (err) {
        toast.error(getApiError(err, t('loadFailed')));
      } finally {
        setLoading(false);
      }
    },
    [t]
  );

  useEffect(() => {
    if (open) void load(1, true);
  }, [open, refreshToken, load]);

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-rose-100 bg-white">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-2 px-4 py-3 text-left text-xs font-semibold text-gray-700 transition-colors hover:bg-rose-50/50"
      >
        <FiClock className="shrink-0 text-rose-500" />
        <span className="flex-1">{t('spinHistoryTitle')}</span>
        {total > 0 && (
          <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-600">
            {total}
          </span>
        )}
        <FiChevronDown
          className={`shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="border-t border-rose-50 px-3 py-3">
          {loading && items.length === 0 ? (
            <p className="py-4 text-center text-xs text-gray-400">{t('common:loading')}</p>
          ) : items.length === 0 ? (
            <p className="py-4 text-center text-xs text-gray-400">{t('spinHistoryEmpty')}</p>
          ) : (
            <ul className="space-y-2">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start gap-2 rounded-xl bg-gray-50/70 px-3 py-2 text-xs"
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-rose-500 ring-1 ring-rose-100">
                    <FiGift size={12} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-gray-700">
                      {item.prizeLabel || t('spinResultTryAgain')}
                    </p>
                    <p className="truncate text-[10px] text-gray-400">
                      {item.programName ? `${item.programName} · ` : ''}
                      {new Date(item.createdAt).toLocaleString()}
                    </p>
                    {(item.points > 0 || item.spinTickets > 0 || item.voucherCode) && (
                      <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-semibold">
                        {item.points > 0 && (
                          <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-amber-700">
                            {t('rewardPoints', { count: item.points })}
                          </span>
                        )}
                        {item.spinTickets > 0 && (
                          <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-amber-700">
                            {t('rewardTickets', { count: item.spinTickets })}
                          </span>
                        )}
                        {item.voucherCode && (
                          <span className="rounded-full bg-rose-100 px-1.5 py-0.5 font-mono text-rose-600">
                            {item.voucherCode}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {items.length < total && (
            <button
              type="button"
              onClick={() => void load(page + 1, false)}
              disabled={loading}
              className="mt-2 w-full rounded-lg border border-gray-200 py-1.5 text-[11px] font-semibold text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-50"
            >
              {loading ? t('common:loading') : t('spinHistoryLoadMore')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
