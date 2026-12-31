import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { FiX } from 'react-icons/fi';
import type { SpinResultDto } from '../../types/loyalty';
import { capitalizePrizeLabel } from './wheelConfig';

interface SpinResultPopupProps {
  open: boolean;
  result: SpinResultDto | null;
  canSpinAgain: boolean;
  canConvert: boolean;
  onSpinAgain: () => void;
  onConvert: () => void;
  onClose: () => void;
}

const CONFETTI = [
  { left: '8%', delay: '0ms', hue: 348, size: 9 },
  { left: '20%', delay: '120ms', hue: 38, size: 8 },
  { left: '32%', delay: '60ms', hue: 20, size: 10 },
  { left: '44%', delay: '200ms', hue: 340, size: 8 },
  { left: '56%', delay: '90ms', hue: 45, size: 9 },
  { left: '68%', delay: '180ms', hue: 15, size: 8 },
  { left: '80%', delay: '40ms', hue: 350, size: 10 },
  { left: '90%', delay: '140ms', hue: 25, size: 8 },
  { left: '14%', delay: '260ms', hue: 30, size: 7 },
  { left: '50%', delay: '280ms', hue: 355, size: 7 },
  { left: '74%', delay: '240ms', hue: 50, size: 7 },
];

function prizeEmoji(type: string, win: boolean): string {
  if (!win) return '🍀';
  switch (type) {
    case 'Points': return '🪙';
    case 'Voucher': return '🎫';
    case 'SpinTicket': return '🎟️';
    case 'Product': return '🎁';
    default: return '🎉';
  }
}

/**
 * Popup kết quả quay: LUÔN hiển thị cho mọi lượt quay (trúng quà lẫn không trúng).
 * Trúng: pháo giấy + phần thưởng + "Nhận quà" / "Quay tiếp".
 * Không trúng: thông điệp khích lệ + "Quay tiếp" (hoặc "Đổi điểm lấy vé") + "Đóng".
 */
export function SpinResultPopup({
  open,
  result,
  canSpinAgain,
  canConvert,
  onSpinAgain,
  onConvert,
  onClose,
}: SpinResultPopupProps) {
  const { t } = useTranslation('loyalty');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !result || typeof document === 'undefined') return null;

  const win = result.prizeType !== 'None';
  const prizeName = capitalizePrizeLabel(result.label);
  const title = win ? t('spinResultWin', { prize: prizeName }) : t('spinResultTryAgain');
  const subtitle = win
    ? t('rewardPopupSubtitle', { defaultValue: 'Phần thưởng đã được thêm vào tài khoản của bạn.' })
    : t('spinLosePopupMessage', { defaultValue: 'Rất tiếc lượt này chưa trúng quà, thử lại ở lượt sau nhé!' });

  const details = win
    ? [
        ...(result.points > 0 ? [t('rewardPoints', { count: result.points })] : []),
        ...(result.spinTickets > 0 ? [t('rewardTickets', { count: result.spinTickets })] : []),
      ]
    : [];

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-live="polite">
      <button
        type="button"
        aria-label={t('widgetClose', { defaultValue: 'Đóng' })}
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-stone-950/45 backdrop-blur-[2px]"
      />

      <div className="reward-pop-in relative w-full max-w-xs overflow-hidden rounded-3xl border-2 border-white bg-gradient-to-br from-amber-50 via-white to-rose-50 p-5 text-center shadow-2xl shadow-rose-900/25">
        {win && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            {CONFETTI.map((piece, idx) => (
              <span
                key={idx}
                className="absolute -top-2 rounded-[2px] motion-reduce:hidden"
                style={{
                  left: piece.left,
                  width: piece.size,
                  height: piece.size * 0.6,
                  background: `hsl(${piece.hue}, 92%, 68%)`,
                  animation: `reward-confetti 1.7s ease-out ${piece.delay} 1 both`,
                }}
              />
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          aria-label={t('widgetClose', { defaultValue: 'Đóng' })}
          className="absolute right-2.5 top-2.5 z-10 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/80 text-text-subtle ring-1 ring-stone-200 transition hover:bg-white hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <FiX size={16} aria-hidden="true" />
        </button>

        <div
          className={`relative mx-auto flex h-16 w-16 items-center justify-center rounded-full text-3xl shadow-lg ring-4 ring-white ${
            win ? 'bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500' : 'bg-gradient-to-br from-emerald-100 to-amber-100'
          }`}
        >
          <span aria-hidden="true">{prizeEmoji(result.prizeType, win)}</span>
        </div>

        <h3 className={`relative mt-3 text-base font-extrabold leading-snug ${win ? 'text-primary' : 'text-text'}`}>
          {title}
        </h3>
        <p className="relative mt-1 text-xs leading-relaxed text-text-muted">{subtitle}</p>

        {win && details.length > 0 && (
          <div className="relative mt-3 flex flex-wrap justify-center gap-1.5">
            {details.map((detail) => (
              <span
                key={detail}
                className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200"
              >
                {detail}
              </span>
            ))}
          </div>
        )}

        {win && result.voucherCode && (
          <div className="relative mt-3">
            <p className="text-[11px] font-medium text-text-subtle">{t('spinVoucherCode')}</p>
            <p className="mt-1 inline-block rounded-xl bg-rose-100 px-3 py-1.5 font-mono text-sm font-bold text-rose-700 ring-1 ring-rose-200">
              {result.voucherCode}
            </p>
          </div>
        )}

        <div className="relative mt-4 flex flex-col gap-2">
          {win ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-2xl bg-gradient-to-r from-rose-600 via-rose-500 to-amber-500 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-rose-900/15 transition hover:brightness-105 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
              >
                {t('spinClaimReward', { defaultValue: 'Nhận quà' })}
              </button>
              {canSpinAgain && (
                <button
                  type="button"
                  onClick={onSpinAgain}
                  className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-2xl bg-white px-4 py-2.5 text-sm font-bold text-primary ring-1 ring-rose-200 transition hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                >
                  {t('spinAgain', { defaultValue: 'Quay tiếp' })}
                </button>
              )}
            </>
          ) : (
            <>
              {canSpinAgain ? (
                <button
                  type="button"
                  onClick={onSpinAgain}
                  className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-2xl bg-gradient-to-r from-rose-600 via-rose-500 to-amber-500 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-rose-900/15 transition hover:brightness-105 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                >
                  {t('spinAgain', { defaultValue: 'Quay tiếp' })}
                </button>
              ) : canConvert ? (
                <button
                  type="button"
                  onClick={onConvert}
                  className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-orange-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-orange-900/20 transition hover:brightness-105 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                >
                  {t('spinConvertNow', { defaultValue: 'Đổi điểm lấy vé' })}
                </button>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-2xl bg-white px-4 py-2.5 text-sm font-bold text-text-muted ring-1 ring-stone-200 transition hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
              >
                {t('widgetClose', { defaultValue: 'Đóng' })}
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
