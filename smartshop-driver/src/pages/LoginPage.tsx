import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { FiEye, FiEyeOff, FiLock, FiMail, FiTruck } from 'react-icons/fi';
import { isCourier, useAuthStore } from '../store/authStore';
import { authService } from '../services/authService';
import { getApiErrorMessage } from '../utils/apiError';

export default function LoginPage() {
  const { t } = useTranslation('driver');
  const navigate = useNavigate();
  const location = useLocation();
  const { setAuth, status, user, logout } = useAuthStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Đã đăng nhập đúng vai trò thì vào thẳng app
  useEffect(() => {
    if (status === 'authenticated' && isCourier(user)) {
      navigate('/', { replace: true });
    }
  }, [status, user, navigate]);

  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    try {
      const result = await authService.login(email.trim(), password);

      if (!isCourier({ ...result })) {
        // Không lưu token của user không phải tài xế
        await authService.revoke().catch(() => undefined);
        logout();
        toast.error(t('notCourier'));
        return;
      }

      setAuth(result);
      toast.success(t('login'));
      navigate(from, { replace: true });
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      // 409: email chưa xác thực - driver app không có OTP, phải xác thực bên web.
      toast.error(getApiErrorMessage(err, t('loginFailed')), {
        duration: status === 409 ? 6000 : 4000,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh flex-col justify-center overflow-hidden bg-surface-muted px-5 py-10">
      <div
        className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full bg-primary/10 blur-2xl"
        aria-hidden
      />

      <div className="relative mx-auto w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-teal-800 text-on-primary shadow-lg">
            <FiTruck size={30} aria-hidden />
          </div>
          <h1 className="text-xl font-bold text-text">{t('loginTitle')}</h1>
          <p className="mt-1 text-sm text-text-muted">{t('loginSubtitle')}</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl bg-white p-5 shadow-card ring-1 ring-border"
        >
          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium text-text">
              {t('email')}
            </label>
            <div className="relative">
              <FiMail
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted"
                aria-hidden
              />
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                inputMode="email"
                required
                className="w-full rounded-xl border border-border bg-surface py-3 pl-10 pr-4 text-base outline-none focus:border-primary"
              />
            </div>
          </div>

          <div>
            <label htmlFor="password" className="mb-1 block text-sm font-medium text-text">
              {t('password')}
            </label>
            <div className="relative">
              <FiLock
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted"
                aria-hidden
              />
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                className="w-full rounded-xl border border-border bg-surface py-3 pl-10 pr-12 text-base outline-none focus:border-primary"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-text-muted"
              >
                {showPassword ? <FiEyeOff size={16} /> : <FiEye size={16} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-base font-semibold text-on-primary transition-colors hover:bg-primary-hover disabled:opacity-60"
          >
            {submitting && (
              <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            )}
            {submitting ? t('loggingIn') : t('login')}
          </button>
        </form>
      </div>
    </div>
  );
}
