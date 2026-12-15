import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { useAuthStore } from '../store/authStore';
import { authService } from '../services/authService';
import { getApiError, getApiErrors } from '../utils/errorHandler';
import AuthPageLayout from '../components/AuthPageLayout';

const RESEND_COOLDOWN_SECONDS = 60;

/* ── Icons ── */
const MailIcon = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none">
    <rect x="3" y="5" width="18" height="14" rx="3" stroke="currentColor" strokeWidth="1.8"/>
    <path d="M4 7l8 6 8-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
  </svg>
);
const KeyIcon = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none">
    <circle cx="8" cy="15" r="4" stroke="currentColor" strokeWidth="1.8"/>
    <path d="M11 12l8-8M16 4l3 3M14 6l3 3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);
const ArrowIcon = ({ className }: { className?: string }) => (
  <svg className={className} width="19" height="19" viewBox="0 0 24 24" fill="none">
    <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);
const CheckIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
    <path d="M5 12l5 5L20 6" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);
const AlertIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
    <line x1="12" y1="8" x2="12" y2="12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
    <line x1="12" y1="16" x2="12.01" y2="16" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
  </svg>
);

type SubmitState = 'idle' | 'loading' | 'success';

export default function VerifyEmailPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { t } = useTranslation(['auth', 'toast']);
  const setAuth = useAuthStore((s) => s.setAuth);

  const redirectTo = useMemo(() => {
    const from = (location.state as { from?: string } | null)?.from;
    return from && from !== '/login' && from !== '/register' ? from : '/';
  }, [location.state]);

  const [email, setEmail] = useState(searchParams.get('email') ?? '');
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState<SubmitState>('idle');
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  // Đếm ngược nút gửi lại mã.
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setCooldown((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const handleSubmit = useCallback(async (e: FormEvent) => {
    e.preventDefault();
    if (status === 'loading') return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrors([t('verifyEmailEmailRequired')]);
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setErrors([t('verifyEmailInvalidCode')]);
      return;
    }

    setErrors([]);
    setStatus('loading');
    try {
      const auth = await authService.verifyEmail(trimmedEmail, code);
      setAuth(auth);
      setStatus('success');
      toast.success(t('toast:emailVerified'));
      setTimeout(() => navigate(redirectTo), 600);
    } catch (err) {
      setErrors(getApiErrors(err, t('verifyEmailFailed')));
      setStatus('idle');
    }
  }, [email, code, status, setAuth, navigate, redirectTo, t]);

  const handleResend = useCallback(async () => {
    if (resending || cooldown > 0) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrors([t('verifyEmailEmailRequired')]);
      return;
    }

    setErrors([]);
    setResending(true);
    try {
      await authService.resendVerification(trimmedEmail);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      toast.success(t('toast:emailVerificationResent'));
    } catch (err) {
      toast.error(getApiError(err, t('verifyEmailResendFailed')));
    } finally {
      setResending(false);
    }
  }, [email, resending, cooldown, t]);

  const btnLabel =
    status === 'loading' ? t('verifyEmailVerifying') :
    status === 'success' ? t('verifyEmailSuccess') :
    t('verifyEmailSubmit');

  const resendLabel =
    cooldown > 0
      ? t('verifyEmailResendIn', { seconds: cooldown })
      : resending
        ? t('verifyEmailResending')
        : t('verifyEmailResend');

  return (
    <AuthPageLayout>
      <div className="lp-card">
        <div className="lp-h-row lp-reveal lp-d3">
          <h2>{t('verifyEmailTitle')}</h2>
          <span className="lp-wave">✉️</span>
        </div>
        <p className="lp-lede lp-reveal lp-d3">{t('verifyEmailSubtitle', { email: email.trim() || t('email') })}</p>

        {errors.length > 0 && (
          <div className="lp-error lp-reveal lp-d3" style={{ marginTop: 20 }}>
            <span className="lp-error-icon"><AlertIcon /></span>
            <div>{errors.map((e, i) => <p key={i}>{e}</p>)}</div>
          </div>
        )}

        <form className="lp-form" onSubmit={handleSubmit} noValidate>
          <div className="lp-reveal lp-d4">
            <label className="lp-field-label" htmlFor="ve-email">{t('email')}</label>
            <div className="lp-input">
              <span className="lp-input-lead"><MailIcon /></span>
              <input
                id="ve-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="lp-reveal lp-d5">
            <label className="lp-field-label" htmlFor="ve-code">{t('verifyEmailCodeLabel')}</label>
            <div className="lp-input">
              <span className="lp-input-lead"><KeyIcon /></span>
              <input
                id="ve-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder={t('verifyEmailCodePlaceholder')}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="text-center text-lg font-semibold tracking-[0.4em]"
                required
              />
            </div>
          </div>

          <button
            className={`lp-submit lp-reveal lp-d7${status === 'success' ? ' success' : ''}`}
            type="submit"
            disabled={status === 'loading' || status === 'success'}
          >
            <span className="lp-submit-inner">
              {status === 'loading' && <span className="lp-spinner" />}
              <span>{btnLabel}</span>
              {status === 'idle' && <ArrowIcon className="lp-arrow" />}
            </span>
          </button>

          <div className="lp-reveal lp-d8" style={{ marginTop: 16, textAlign: 'center' }}>
            <button
              type="button"
              onClick={handleResend}
              disabled={resending || cooldown > 0}
              className="text-sm font-semibold text-rose-600 hover:text-rose-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {resendLabel}
            </button>
          </div>

          {status === 'success' && (
            <p className="lp-reveal lp-d8" style={{ marginTop: 12, textAlign: 'center', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <CheckIcon /> {t('verifyEmailSuccess')}
            </p>
          )}

          <p className="lp-signup lp-reveal lp-d8">
            {t('hasAccount')}{' '}
            <Link to="/login">{t('login')}</Link>
          </p>
        </form>
      </div>
    </AuthPageLayout>
  );
}
