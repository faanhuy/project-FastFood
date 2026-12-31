import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FiGift, FiMessageCircle, FiX, FiCalendar } from 'react-icons/fi';
import { useAuthStore } from '../store/authStore';
import { useChatStore } from '../store/chatStore';
import { useLoyaltyWidgetStore } from '../store/useLoyaltyWidgetStore';
import { useMobileUiStore } from '../store/useMobileUiStore';
import { loyaltyService } from '../services/loyaltyService';
import { LOYALTY_POINTS_CHANGED } from '../utils/loyaltyEvents';

const HIDDEN_PREFIXES = ['/cart', '/checkout', '/login', '/register', '/verify-email', '/admin'];

/** Nút nổi gộp (mobile): mở menu chọn Chat hoặc Điểm danh & Vòng quay. */
export default function FloatingActions() {
  const { t } = useTranslation();
  const location = useLocation();
  const status = useAuthStore((s) => s.status);
  const isAuthenticated = status === 'authenticated';
  const chatOpen = useChatStore((s) => s.isOpen);
  const openChat = useChatStore((s) => s.open);
  const hasUnreadChat = useChatStore((s) => s.hasUnread);
  const loyaltyDialogOpen = useLoyaltyWidgetStore((s) => s.dialogOpen);
  const requestLoyaltyOpen = useLoyaltyWidgetStore((s) => s.requestOpen);
  const loyaltyVisible = useLoyaltyWidgetStore((s) => s.visible);
  const searchOpen = useMobileUiStore((s) => s.searchOpen);
  const accountSheetOpen = useMobileUiStore((s) => s.accountSheetOpen);

  const [menuState, setMenuState] = useState({ open: false, key: '' });
  const locationKey = location.pathname + location.search;
  const menuOpen = menuState.open && menuState.key === locationKey;
  const setMenuOpen = (v: boolean | ((prev: boolean) => boolean)) => {
    setMenuState((s) => {
      const current = s.open && s.key === locationKey;
      const next = typeof v === 'function' ? v(current) : v;
      return { open: next, key: locationKey };
    });
  };
  const [checkInPending, setCheckInPending] = useState(false);

  const hiddenRoute = HIDDEN_PREFIXES.some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`));
  const hidden = hiddenRoute || searchOpen || accountSheetOpen || chatOpen || loyaltyDialogOpen;

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    const refresh = async () => {
      try {
        const checkIn = await loyaltyService.getCheckInStatus();
        if (active) setCheckInPending(checkIn.enabled && !checkIn.checkedInToday);
      } catch { /* ignore */ }
    };
    void refresh();
    window.addEventListener(LOYALTY_POINTS_CHANGED, refresh);
    return () => { active = false; window.removeEventListener(LOYALTY_POINTS_CHANGED, refresh); };
  }, [isAuthenticated]);

  if (hidden) return null;

  const hasGiftDot = isAuthenticated && checkInPending && loyaltyVisible;
  const hasDot = hasGiftDot || hasUnreadChat;

  return (
    <div
      className="floating-widget fixed right-4 bottom-20 z-50 flex flex-col items-end gap-3 md:bottom-6 md:right-6 md:hidden"
      style={{ bottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))' }}
    >
      {menuOpen && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-0 cursor-default"
            aria-label={t('close', { ns: 'common', defaultValue: 'Đóng' })}
            onClick={() => setMenuOpen(false)}
          />
          <div className="fab-menu-in relative z-10 w-[220px] origin-bottom-right overflow-hidden rounded-2xl border border-border bg-surface p-1.5 shadow-xl shadow-rose-900/10 transition-all duration-200">
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => { setMenuOpen(false); requestLoyaltyOpen(); }}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-text hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                  <FiCalendar size={18} aria-hidden="true" />
                  {hasGiftDot && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-white" />}
                </span>
                <span className="min-w-0 flex-1">{t('checkinAndSpin')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => { setMenuOpen(false); openChat(); }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-text hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-50 text-primary">
                <FiMessageCircle size={18} aria-hidden="true" />
                {hasUnreadChat && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-white" />}
              </span>
              <span className="min-w-0 flex-1">{t('assistant')}</span>
            </button>
          </div>
        </>
      )}

      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        className="relative z-10 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-rose-600 to-amber-500 text-white shadow-lg shadow-rose-900/20 ring-4 ring-white/80 transition-transform active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={menuOpen ? t('close', { ns: 'common', defaultValue: 'Đóng' }) : t('supportActions', { ns: 'common', defaultValue: 'Hỗ trợ & ưu đãi' })}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
      >
        <span className={`flex items-center justify-center transition-transform duration-200 ${menuOpen ? 'rotate-90' : 'rotate-0'}`}>
          {menuOpen ? <FiX size={22} aria-hidden="true" /> : <FiGift size={22} aria-hidden="true" />}
        </span>
        {!menuOpen && hasDot && (
          <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-primary ring-2 ring-white" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
