import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FiCalendar, FiEyeOff, FiGift, FiX } from 'react-icons/fi';
import { loyaltyService } from '../../services/loyaltyService';
import { useAuthStore } from '../../store/authStore';
import { useChatStore } from '../../store/chatStore';
import { useLoyaltyWidgetStore } from '../../store/useLoyaltyWidgetStore';
import { LOYALTY_POINTS_CHANGED } from '../../utils/loyaltyEvents';
import { CheckInCard } from './CheckInCard';
import { SpinWheel } from './SpinWheel';

const HIDDEN_PREFIXES = ['/admin', '/login', '/register', '/verify-email'];

type WidgetTab = 'checkIn' | 'spin';

/**
 * Nút nổi Điểm danh & Vòng quay: mở popup ngay tại trang đang xem.
 * Mobile (<640px): bottom sheet max-h-[92dvh] có thanh kéo + safe-area + CTA dính đáy.
 * Tablet/Desktop (>=768px): centered modal max-w-[960px], backdrop blur, khóa scroll nền.
 */
export function LoyaltyWidget() {
  const { t } = useTranslation('loyalty');
  const location = useLocation();
  const status = useAuthStore((state) => state.status);
  const visible = useLoyaltyWidgetStore((state) => state.visible);
  const setVisible = useLoyaltyWidgetStore((state) => state.setVisible);
  const setDialogOpen = useLoyaltyWidgetStore((state) => state.setDialogOpen);
  const chatOpen = useChatStore((state) => state.isOpen);
  const toggleChat = useChatStore((state) => state.toggleOpen);
  const openRequest = useLoyaltyWidgetStore((state) => state.openRequest);
  // Gắn popup với path đang mở: chuyển trang hoặc ẩn widget là tự đóng.
  const [openPath, setOpenPath] = useState<string | null>(null);
  const [tab, setTab] = useState<WidgetTab>('checkIn');

  // Mở theo yêu cầu từ bottom sheet / FAB.
  useEffect(() => {
    if (openRequest === 0) return;
    if (chatOpen) toggleChat();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- respond to external open signal
    setOpenPath(location.pathname);
  }, [openRequest]); // eslint-disable-line react-hooks/exhaustive-deps
  // Hôm nay chưa điểm danh: gắn badge nhấp nháy để khách dễ thấy nút quà.
  const [checkInPending, setCheckInPending] = useState(false);
  // Khi chat mở thì ẩn panel loyalty để không chồng nhau.
  const open = openPath === location.pathname && visible && !chatOpen;
  const close = () => setOpenPath(null);

  useEffect(() => {
    setDialogOpen(open);
    return () => setDialogOpen(false);
  }, [open, setDialogOpen]);

  // Khóa scroll nền khi modal/sheet mở; phím Esc đóng.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (status !== 'authenticated') return;

    let active = true;
    const refresh = async () => {
      try {
        const checkIn = await loyaltyService.getCheckInStatus();
        if (active) setCheckInPending(checkIn.enabled && !checkIn.checkedInToday);
      } catch {
        // Badge chỉ là gợi ý; lỗi mạng thì giữ trạng thái cũ.
      }
    };

    void refresh();
    window.addEventListener(LOYALTY_POINTS_CHANGED, refresh);
    return () => {
      active = false;
      window.removeEventListener(LOYALTY_POINTS_CHANGED, refresh);
    };
  }, [status]);

  const hiddenRoute = HIDDEN_PREFIXES.some(
    (prefix) => location.pathname === prefix || location.pathname.startsWith(`${prefix}/`)
  );

  if (status !== 'authenticated' || !visible || hiddenRoute) return null;

  return (
    <>
      {open && (
        <>
          <button
            type="button"
            aria-label={t('widgetClose')}
            onClick={close}
            className="fixed inset-0 z-40 cursor-default bg-stone-950/40 backdrop-blur-[2px]"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('widgetTitle')}
            className="fixed inset-x-0 bottom-0 z-50 flex max-h-[90vh] flex-col overflow-hidden rounded-t-[1.75rem] border border-rose-100 bg-surface shadow-2xl shadow-rose-900/20 md:inset-4 md:bottom-auto md:left-1/2 md:right-auto md:top-1/2 md:h-[600px] md:w-[880px] md:max-w-[92vw] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[1.75rem]"
            style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
          >
            <div className="flex justify-center pt-2 md:hidden" aria-hidden="true">
              <span className="h-1.5 w-12 rounded-full bg-stone-300/80" />
            </div>

            <div className="flex shrink-0 items-center justify-between gap-3 bg-gradient-to-r from-rose-600 via-rose-500 to-amber-500 px-4 py-3 text-white md:px-6 md:py-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/20 ring-1 ring-white/30">
                  <FiGift size={18} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold leading-tight sm:text-base">{t('widgetTitle')}</p>
                  <p className="text-[11px] leading-snug text-white/95 sm:text-xs">{t('widgetSubtitle')}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setVisible(false);
                    close();
                  }}
                  title={t('widgetHideHint')}
                  aria-label={t('widgetHide')}
                  className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/30 transition-colors hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <FiEyeOff size={18} />
                </button>
                <button
                  type="button"
                  onClick={close}
                  aria-label={t('widgetClose')}
                  className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/30 transition-colors hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <FiX size={20} />
                </button>
              </div>
            </div>

            <div className="flex h-[3.25rem] shrink-0 gap-1 border-b border-rose-100 bg-surface px-3 pt-1.5 md:h-14 md:px-6">
              <button
                type="button"
                onClick={() => setTab('checkIn')}
                className={`flex h-full flex-1 cursor-pointer items-center justify-center gap-2 rounded-t-xl px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:max-w-[14rem] ${
                  tab === 'checkIn'
                    ? 'bg-primary-soft text-primary'
                    : 'text-text-subtle hover:bg-surface-muted hover:text-text'
                }`}
              >
                <FiCalendar size={16} aria-hidden="true" />
                <span>{t('widgetCheckInTab')}</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('spin')}
                className={`flex h-full flex-1 cursor-pointer items-center justify-center gap-2 rounded-t-xl px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:max-w-[14rem] ${
                  tab === 'spin'
                    ? 'bg-primary-soft text-primary'
                    : 'text-text-subtle hover:bg-surface-muted hover:text-text'
                }`}
              >
                <FiGift size={16} aria-hidden="true" />
                <span>{t('widgetSpinTab')}</span>
              </button>
            </div>

            <div className="loyalty-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain bg-gradient-to-b from-rose-50/70 via-amber-50/30 to-white px-3 pt-3 md:p-6 [overflow-anchor:none]">
              {tab === 'checkIn' ? <CheckInCard /> : <SpinWheel />}
            </div>
          </div>
        </>
      )}

      {!open && (
        <button
          type="button"
          onClick={() => {
            // Hai panel cùng góc màn hình: mở cái này thì đóng chat để không chồng nhau.
            if (chatOpen) toggleChat();
            setOpenPath(location.pathname);
          }}
          aria-label={t('widgetOpen')}
          title={t('widgetOpen')}
          aria-expanded={false}
          className={`floating-widget fixed bottom-[5.25rem] right-5 z-30 hidden h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-gradient-to-br from-amber-500 to-rose-500 text-white shadow-lg shadow-amber-900/20 ring-4 transition-all hover:-translate-y-0.5 hover:shadow-xl active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:hover:translate-y-0 md:flex ${
            checkInPending ? 'ring-amber-200/90' : 'ring-white/70'
          }`}
        >
          <FiGift size={22} aria-hidden="true" />
          {checkInPending && (
            <span className="absolute -right-1 -top-1 flex h-4 w-4" title={t('widgetCheckInPending')}>
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75 motion-reduce:animate-none" />
              <span className="relative inline-flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-white ring-2 ring-white">
                !
              </span>
            </span>
          )}
        </button>
      )}
    </>
  );
}
