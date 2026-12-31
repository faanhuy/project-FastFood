import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

interface Props {
  active: 'login' | 'register';
}

/** Segmented control chuyển giữa Đăng nhập và Đăng ký trên cùng giao diện. */
export default function AuthTabs({ active }: Props) {
  const { t } = useTranslation('auth');
  const baseClass =
    'flex h-8 items-center justify-center rounded-lg text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 sm:h-10';

  return (
    <div className="mb-3 grid grid-cols-2 rounded-xl bg-slate-100 p-1 sm:mb-6">
      <Link
        to="/login"
        aria-current={active === 'login' ? 'page' : undefined}
        className={`${baseClass} ${
          active === 'login'
            ? 'bg-white text-rose-600 shadow-sm'
            : 'text-slate-500 hover:text-slate-700'
        }`}
      >
        {t('login')}
      </Link>
      <Link
        to="/register"
        aria-current={active === 'register' ? 'page' : undefined}
        className={`${baseClass} ${
          active === 'register'
            ? 'bg-white text-rose-600 shadow-sm'
            : 'text-slate-500 hover:text-slate-700'
        }`}
      >
        {t('register')}
      </Link>
    </div>
  );
}
