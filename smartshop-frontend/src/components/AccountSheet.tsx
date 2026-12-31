import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  FiX, FiUser, FiPackage, FiHeart, FiGift, FiGrid, FiGlobe, FiSun, FiMoon,
  FiLogOut, FiChevronRight, FiLogIn, FiUserPlus,
} from 'react-icons/fi';
import { useAuthStore } from '../store/authStore';
import { useWishlistStore } from '../store/useWishlistStore';
import { useLanguageStore } from '../store/useLanguageStore';
import { useBadgeCountsStore } from '../store/useBadgeCountsStore';
import { useMobileUiStore } from '../store/useMobileUiStore';
import { useTheme } from '../hooks/useTheme';
import { logoutUser } from '../services/authService';
import { useLoyaltyWidgetStore } from '../store/useLoyaltyWidgetStore';

const rowClass =
  'flex min-h-[48px] w-full items-center gap-3 px-4 text-left text-[15px] text-text transition-colors hover:bg-surface-muted active:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

export default function AccountSheet() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuthStore();
  const wishlistCount = useWishlistStore((s) => s.productIds.size);
  const { language, setLanguage } = useLanguageStore();
  const resetBadgeCounts = useBadgeCountsStore((s) => s.reset);
  const open = useMobileUiStore((s) => s.accountSheetOpen);
  const close = useMobileUiStore((s) => s.closeAccountSheet);
  const { isDark, toggle: toggleTheme } = useTheme();
  const requestLoyaltyOpen = useLoyaltyWidgetStore((s) => s.requestOpen);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    // focus first focusable
    const tmr = window.setTimeout(() => {
      const el = panelRef.current?.querySelector<HTMLElement>('button, a[href]');
      el?.focus();
    }, 30);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(tmr);
    };
  }, [open, close]);

  if (!open) return null;

  const go = (to: string) => { close(); navigate(to); };
  const handleLogout = () => { close(); resetBadgeCounts(); logoutUser(); navigate('/login'); };
  const handleLoyalty = () => { close(); requestLoyaltyOpen(); };

  const initial = user?.firstName?.charAt(0)?.toUpperCase();

  return (
    <div className="fixed inset-0 z-[80] md:hidden" role="dialog" aria-modal="true" aria-label={t('account', { ns: 'common', defaultValue: 'Tài khoản' })}>
      <button
        type="button"
        className="absolute inset-0 bg-black/45"
        aria-label={t('close', { ns: 'common', defaultValue: 'Đóng' })}
        onClick={close}
      />
      <div
        ref={panelRef}
        className="absolute inset-x-0 bottom-0 max-h-[min(88dvh,720px)] overflow-y-auto rounded-t-3xl border-t border-border bg-surface pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] shadow-2xl"
      >
        <div className="flex justify-center pt-2" aria-hidden="true">
          <span className="h-1.5 w-12 rounded-full bg-stone-300/80" />
        </div>

        <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-2">
          <div className="min-w-0">
            {isAuthenticated ? (
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-base font-bold text-on-primary">
                  {initial ?? <FiUser size={18} aria-hidden="true" />}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-text">{user?.firstName} {user?.lastName}</p>
                  <p className="truncate text-sm text-text-subtle">{user?.email}</p>
                </div>
              </div>
            ) : (
              <div>
                <p className="text-base font-semibold text-text">{t('account', { ns: 'common', defaultValue: 'Tài khoản' })}</p>
                <p className="mt-0.5 text-sm text-text-subtle">{t('loginToContinue', { ns: 'auth', defaultValue: 'Đăng nhập để tiếp tục' })}</p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={close}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-text-muted hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t('close', { ns: 'common', defaultValue: 'Đóng' })}
          >
            <FiX size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="h-px bg-border/80" />

        <div className="py-1">
          {isAuthenticated ? (
            <>
              <button type="button" className={rowClass} onClick={() => go('/profile')}>
                <FiUser size={20} className="shrink-0 text-text-subtle" aria-hidden="true" />
                <span className="flex-1 min-w-0 truncate">{t('profile', { ns: 'auth' })}</span>
                <FiChevronRight size={18} className="shrink-0 text-text-subtle" aria-hidden="true" />
              </button>
              <button type="button" className={rowClass} onClick={() => go('/orders')}>
                <FiPackage size={20} className="shrink-0 text-text-subtle" aria-hidden="true" />
                <span className="flex-1 min-w-0 truncate">{t('myOrders', { ns: 'auth' })}</span>
                <FiChevronRight size={18} className="shrink-0 text-text-subtle" aria-hidden="true" />
              </button>
              <button type="button" className={rowClass} onClick={() => go('/wishlist')}>
                <FiHeart size={20} className="shrink-0 text-text-subtle" aria-hidden="true" />
                <span className="flex-1 min-w-0 truncate">{t('wishlist', { ns: 'product' })}</span>
                {wishlistCount > 0 && <span className="mr-1 rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary">{wishlistCount > 99 ? '99+' : wishlistCount}</span>}
                <FiChevronRight size={18} className="shrink-0 text-text-subtle" aria-hidden="true" />
              </button>
              <button type="button" className={rowClass} onClick={handleLoyalty}>
                <FiGift size={20} className="shrink-0 text-text-subtle" aria-hidden="true" />
                <span className="flex-1 min-w-0 truncate">{t('checkinAndSpin')}</span>
                <FiChevronRight size={18} className="shrink-0 text-text-subtle" aria-hidden="true" />
              </button>
              {user?.role === 'Admin' && (
                <button type="button" className={rowClass} onClick={() => go('/admin')}>
                  <FiGrid size={20} className="shrink-0 text-text-subtle" aria-hidden="true" />
                  <span className="flex-1 min-w-0 truncate">{t('adminPanel', { ns: 'auth' })}</span>
                  <FiChevronRight size={18} className="shrink-0 text-text-subtle" aria-hidden="true" />
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" className={rowClass} onClick={() => go('/login')}>
                <FiLogIn size={20} className="shrink-0 text-text-subtle" aria-hidden="true" />
                <span className="flex-1 min-w-0 truncate">{t('login', { ns: 'auth' })}</span>
                <FiChevronRight size={18} className="shrink-0 text-text-subtle" aria-hidden="true" />
              </button>
              <button type="button" className={rowClass} onClick={() => go('/register')}>
                <FiUserPlus size={20} className="shrink-0 text-text-subtle" aria-hidden="true" />
                <span className="flex-1 min-w-0 truncate">{t('register', { ns: 'auth' })}</span>
                <FiChevronRight size={18} className="shrink-0 text-text-subtle" aria-hidden="true" />
              </button>
            </>
          )}
        </div>

        <div className="h-px bg-border/80" />

        <div className="py-1">
          <div className="flex min-h-[48px] items-center gap-3 px-4">
            <FiGlobe size={20} className="shrink-0 text-text-subtle" aria-hidden="true" />
            <span className="flex-1 min-w-0 truncate text-[15px] text-text">{t('language', { ns: 'common' })}</span>
            <div className="flex items-center gap-1 rounded-full border border-border bg-surface-muted p-0.5">
              {(['vi', 'en'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLanguage(code)}
                  className={`min-h-[36px] min-w-[44px] rounded-full px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    language === code ? 'bg-white text-primary shadow-sm' : 'text-text-subtle hover:text-text'
                  }`}
                  aria-pressed={language === code}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <button type="button" className={rowClass} onClick={toggleTheme}>
            {isDark ? <FiSun size={20} className="shrink-0 text-text-subtle" aria-hidden="true" /> : <FiMoon size={20} className="shrink-0 text-text-subtle" aria-hidden="true" />}
            <span className="flex-1 min-w-0 truncate">{isDark ? t('switchToLight', { ns: 'common', defaultValue: 'Chế độ sáng' }) : t('switchToDark', { ns: 'common', defaultValue: 'Chế độ tối' })}</span>
            <span className="text-sm text-text-subtle">{isDark ? t('lightMode', { ns: 'common', defaultValue: 'Sáng' }) : t('darkMode', { ns: 'common', defaultValue: 'Tối' })}</span>
          </button>
        </div>

        {isAuthenticated && (
          <>
            <div className="h-px bg-border/80" />
            <div className="py-1">
              <button type="button" className={rowClass} onClick={handleLogout}>
                <FiLogOut size={20} className="shrink-0 text-red-500" aria-hidden="true" />
                <span className="flex-1 min-w-0 truncate text-red-600">{t('logout', { ns: 'auth' })}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
