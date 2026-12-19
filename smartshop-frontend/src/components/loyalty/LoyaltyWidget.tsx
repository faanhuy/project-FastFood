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
 * Nút nổi Điểm danh & Vòng quay: mở popup ngay tại trang đang xem thay vì phải
 * vào trang cá nhân. Có thể ẩn/hiện, trạng thái được nhớ trong localStorage.
 */
export function LoyaltyWidget() {
  const { t } = useTranslation('loyalty');
  const location = useLocation();
  const status = useAuthStore((state) => state.status);
  const visible = useLoyaltyWidgetStore((state) => state.visible);
  const setVisible = useLoyaltyWidgetStore((state) => state.setVisible);
  const chatOpen = useChatStore((state) => state.isOpen);
  const toggleChat = useChatStore((state) => state.toggleOpen);
  // Gắn popup với path đang mở: chuyển trang hoặc ẩn widget là tự đóng, không cần effect.
  const [openPath, setOpenPath] = useState<string | null>(null);
  const [tab, setTab] = useState<WidgetTab>('checkIn');
  // Hôm nay chưa điểm danh: gắn badge nhấp nháy để khách dễ thấy nút quà.
  const [checkInPending, setCheckInPending] = useState(false);
  const open = openPath === location.pathname && visible;
  const close = () => setOpenPath(null);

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

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenPath(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const hiddenRoute = HIDDEN_PREFIXES.some(
    (prefix) => location.pathname === prefix || location.pathname.startsWith(`${prefix}/`)
  );

  if (status !== 'authenticated' || !visible || hiddenRoute) return null;

  return (
    <>
      {open && (
        <>
          {/* Chạm ra ngoài để đóng trên mobile */}
          <button
            type="button"
            aria-label={t('widgetClose')}
            onClick={close}
            className="fixed inset-0 z-40 bg-black/20 sm:hidden"
          />

          <div className="fixed bottom-56 left-4 right-4 z-50 flex h-[calc(100dvh-17rem)] flex-col overflow-hidden rounded-2xl border border-rose-100 bg-white shadow-2xl sm:bottom-44 sm:left-auto sm:right-6 sm:h-[min(560px,calc(100dvh-12rem))] sm:w-[380px]">
            <div className="flex shrink-0 items-center justify-between gap-2 bg-gradient-to-r from-rose-500 via-rose-500 to-amber-500 px-4 py-3 text-white">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20">
                  <FiGift size={17} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{t('widgetTitle')}</p>
                  <p className="truncate text-[11px] text-white/80">{t('widgetSubtitle')}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setVisible(false);
                    close();
                  }}
                  title={t('widgetHideHint')}
                  aria-label={t('widgetHide')}
                  className="rounded-full p-1.5 transition-colors hover:bg-white/20"
                >
                  <FiEyeOff size={16} />
                </button>
                <button
                  type="button"
                  onClick={close}
                  aria-label={t('widgetClose')}
                  className="rounded-full p-1.5 transition-colors hover:bg-white/20"
                >
                  <FiX size={18} />
                </button>
              </div>
            </div>

            <div className="flex shrink-0 gap-1 border-b border-rose-100 bg-white px-3 pt-2">
              <button
                type="button"
                onClick={() => setTab('checkIn')}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-t-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  tab === 'checkIn'
                    ? 'bg-rose-50 text-rose-600'
                    : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
                }`}
              >
                <FiCalendar size={14} />
                {t('widgetCheckInTab')}
                {checkInPending && tab !== 'checkIn' && (
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setTab('spin')}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-t-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  tab === 'spin'
                    ? 'bg-rose-50 text-rose-600'
                    : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
                }`}
              >
                <FiGift size={14} />
                {t('widgetSpinTab')}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto bg-rose-50/40 p-3 [overflow-anchor:none]">
              {tab === 'checkIn' ? <CheckInCard /> : <SpinWheel />}
            </div>
          </div>
        </>
      )}

      <button
        type="button"
        onClick={() => {
          const opening = openPath !== location.pathname;
          // Hai panel cùng góc màn hình: mở cái này thì đóng chat để không chồng nhau.
          if (opening && chatOpen) toggleChat();
          setOpenPath(opening ? location.pathname : null);
        }}
        aria-label={open ? t('widgetClose') : t('widgetOpen')}
        title={open ? t('widgetClose') : t('widgetOpen')}
        className={`fixed bottom-40 right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-amber-500 text-white shadow-xl ring-4 transition-all hover:scale-105 hover:shadow-2xl active:scale-95 sm:bottom-24 sm:right-6 ${
          checkInPending && !open ? 'ring-rose-300/90' : 'ring-white/70'
        }`}
      >
        {open ? <FiX size={22} /> : <FiGift size={22} />}
        {!open && checkInPending && (
          <span className="absolute -right-1 -top-1 flex h-4 w-4" title={t('widgetCheckInPending')}>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
            <span className="relative inline-flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[9px] font-bold text-white ring-2 ring-white">
              !
            </span>
          </span>
        )}
      </button>
    </>
  );
}
