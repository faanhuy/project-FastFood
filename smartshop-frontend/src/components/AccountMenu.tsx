import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  FiUser,
  FiHeart,
  FiPackage,
  FiGrid,
  FiLogOut,
  FiChevronDown,
  FiCheck,
} from 'react-icons/fi';
import { useAuthStore } from '../store/authStore';
import { logoutUser } from '../services/authService';
import { useWishlistStore } from '../store/useWishlistStore';
import { useLanguageStore } from '../store/useLanguageStore';
import { useBadgeCountsStore } from '../store/useBadgeCountsStore';
import PortalDropdown from './PortalDropdown';
import { Badge } from './ui';

const itemClass =
  'flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm text-gray-700 transition-colors hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:bg-rose-50';

/** Menu tài khoản gộp các lối tắt cá nhân — dùng cho header trên mobile. */
export default function AccountMenu() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const wishlistCount = useWishlistStore((s) => s.productIds.size);
  const { language, setLanguage } = useLanguageStore();
  const resetBadgeCounts = useBadgeCountsStore((s) => s.reset);

  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleLogout = () => {
    close();
    resetBadgeCounts();
    logoutUser();
    navigate('/login');
  };

  const initial = user?.firstName?.charAt(0)?.toUpperCase();

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="account-menu"
        aria-label={t('accountMenu', { ns: 'common' })}
        className="inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-rose-200 bg-rose-50 py-1 pl-1 pr-2 text-rose-700 transition-colors hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-500 text-[11px] font-bold text-white">
          {initial ?? <FiUser size={12} aria-hidden="true" />}
        </span>
        <FiChevronDown
          size={13}
          aria-hidden="true"
          className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      <PortalDropdown
        open={open}
        anchorRef={triggerRef}
        onClose={close}
        onEscape={() => {
          close();
          triggerRef.current?.focus();
        }}
        align="right"
        id="account-menu"
        role="menu"
        aria-label={t('accountMenu', { ns: 'common' })}
        className="w-60 overflow-hidden rounded-xl border border-gray-100 bg-white py-1 shadow-lg"
      >
        <div className="border-b border-gray-100 px-3 py-2">
          <p className="truncate text-sm font-semibold text-gray-900">
            {user?.firstName} {user?.lastName}
          </p>
          <p className="truncate text-xs text-gray-500">{user?.email}</p>
        </div>

        <Link to="/profile" role="menuitem" onClick={close} className={itemClass}>
          <FiUser size={16} aria-hidden="true" />
          <span className="flex-1">{t('profile', { ns: 'auth' })}</span>
        </Link>

        <Link to="/wishlist" role="menuitem" onClick={close} className={itemClass}>
          <FiHeart size={16} aria-hidden="true" />
          <span className="flex-1">{t('wishlist', { ns: 'product' })}</span>
          {wishlistCount > 0 && (
            <Badge variant="notification" size="sm">
              {wishlistCount > 99 ? '99+' : wishlistCount}
            </Badge>
          )}
        </Link>

        <Link to="/orders" role="menuitem" onClick={close} className={itemClass}>
          <FiPackage size={16} aria-hidden="true" />
          <span className="flex-1">{t('myOrders', { ns: 'auth' })}</span>
        </Link>

        {user?.role === 'Admin' && (
          <Link to="/admin" role="menuitem" onClick={close} className={itemClass}>
            <FiGrid size={16} aria-hidden="true" />
            <span className="flex-1">{t('adminPanel', { ns: 'auth' })}</span>
          </Link>
        )}

        <div className="my-1 border-t border-gray-100" />

        <p className="px-3 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
          {t('language', { ns: 'common' })}
        </p>
        {(['vi', 'en'] as const).map((code) => (
          <button
            key={code}
            type="button"
            role="menuitemradio"
            aria-checked={language === code}
            onClick={() => {
              setLanguage(code);
              close();
            }}
            className={itemClass}
          >
            <span className="w-4 shrink-0">
              {language === code && <FiCheck size={14} aria-hidden="true" />}
            </span>
            <span className="flex-1">{code === 'vi' ? 'Tiếng Việt' : 'English'}</span>
          </button>
        ))}

        <div className="my-1 border-t border-gray-100" />

        <button
          type="button"
          role="menuitem"
          onClick={handleLogout}
          className={`${itemClass} text-red-600 hover:bg-red-50 hover:text-red-700`}
        >
          <FiLogOut size={16} aria-hidden="true" />
          <span className="flex-1">{t('logout', { ns: 'auth' })}</span>
        </button>
      </PortalDropdown>
    </div>
  );
}
