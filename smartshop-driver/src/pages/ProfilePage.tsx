import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  FiChevronRight,
  FiLogOut,
  FiMail,
  FiMessageSquare,
  FiShield,
  FiSmartphone,
  FiUser,
} from 'react-icons/fi';
import { useAuthStore } from '../store/authStore';
import { authService } from '../services/authService';
import LanguageSwitcher from '../components/LanguageSwitcher';
import { useConfirm } from '../hooks/useConfirm';
import { initials } from '../utils/initials';

export default function ProfilePage() {
  const { t } = useTranslation('driver');
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const { confirm, confirmDialog } = useConfirm();

  const displayName = user ? `${user.firstName} ${user.lastName}`.trim() : '';

  const handleLogout = async () => {
    const ok = await confirm({
      title: t('common:logout'),
      message: t('logoutConfirm'),
      confirmLabel: t('common:logout'),
      variant: 'danger',
    });
    if (!ok) return;
    // Xóa refresh cookie phía server trước khi xóa phiên trong bộ nhớ.
    await authService.revoke().catch(() => undefined);
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold text-text">{t('profileTitle')}</h2>

      <div className="rounded-2xl bg-white p-5 text-center shadow-card ring-1 ring-border">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-primary-soft text-xl font-bold text-primary">
          {initials(displayName)}
        </span>
        <p className="mt-3 text-base font-semibold text-text">{displayName}</p>
        <p className="mt-0.5 text-sm text-text-muted">{user?.email}</p>
        <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary ring-1 ring-primary/20">
          <FiShield size={12} aria-hidden />
          {t('role')}: {user?.role}
        </span>
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-border">
        <dl className="divide-y divide-border text-sm">
          <div className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
            <FiUser className="shrink-0 text-text-muted" aria-hidden />
            <dt className="text-text-muted">{t('profileName')}</dt>
            <dd className="ml-auto truncate font-medium text-text">{displayName}</dd>
          </div>
          <div className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
            <FiMail className="shrink-0 text-text-muted" aria-hidden />
            <dt className="text-text-muted">{t('email')}</dt>
            <dd className="ml-auto truncate font-medium text-text">{user?.email}</dd>
          </div>
          <div className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
            <FiSmartphone className="shrink-0 text-text-muted" aria-hidden />
            <dt className="text-text-muted">{t('profileApp')}</dt>
            <dd className="ml-auto truncate font-medium text-text">{t('common:appName')}</dd>
          </div>
        </dl>
      </div>

      <div className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-card ring-1 ring-border">
        <span className="text-sm text-text-muted">{t('language')}</span>
        <LanguageSwitcher />
      </div>

      <Link
        to="/feedback"
        className="flex min-h-12 items-center gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-border active:bg-surface-muted"
      >
        <FiMessageSquare className="shrink-0 text-text-muted" aria-hidden />
        <span className="text-sm font-medium text-text">{t('feedbackLink')}</span>
        <FiChevronRight className="ml-auto shrink-0 text-text-muted" aria-hidden />
      </Link>

      <button
        onClick={handleLogout}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-white text-base font-medium text-red-600 active:bg-red-50"
      >
        <FiLogOut aria-hidden />
        {t('common:logout')}
      </button>

      {confirmDialog}
    </section>
  );
}
