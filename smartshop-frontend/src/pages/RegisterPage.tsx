import { useState, useCallback, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { authService } from '../services/authService';
import { getApiErrors } from '../utils/errorHandler';
import AuthPageLayout from '../components/AuthPageLayout';
import AuthTabs from '../components/AuthTabs';

type SubmitState = 'idle' | 'loading' | 'success';

/* ── Icons ── */
const UserIcon = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none">
    <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.8"/>
    <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
  </svg>
);
const MailIcon = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none">
    <rect x="3" y="5" width="18" height="14" rx="3" stroke="currentColor" strokeWidth="1.8"/>
    <path d="M4 7l8 6 8-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
  </svg>
);
const LockIcon = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none">
    <rect x="4" y="10" width="16" height="11" rx="3" stroke="currentColor" strokeWidth="1.8"/>
    <path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
  </svg>
);
const EyeIcon = ({ off }: { off: boolean }) => off ? (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
    <path d="M3 3l18 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
    <path d="M10.6 6.2A9.7 9.7 0 0 1 12 5c6.4 0 10 7 10 7a16.8 16.8 0 0 1-3.3 3.9M6.5 7.5C3.7 9 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 3.4-.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
  </svg>
) : (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" stroke="currentColor" strokeWidth="1.8"/>
    <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8"/>
  </svg>
);
const ArrowIcon = ({ className }: { className?: string }) => (
  <svg className={className} width="19" height="19" viewBox="0 0 24 24" fill="none">
    <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);
const AlertIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
    <line x1="12" y1="8" x2="12" y2="12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
    <line x1="12" y1="16" x2="12.01" y2="16" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
  </svg>
);

export default function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const redirectTo = from && from !== '/login' && from !== '/register' ? from : '/';
  const { t } = useTranslation(['auth', 'toast']);

  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '' });
  const [showPwd, setShowPwd] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState<SubmitState>('idle');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = useCallback(async (e: FormEvent) => {
    e.preventDefault();
    if (status === 'loading') return;
    setErrors([]);
    setStatus('loading');
    try {
      const pending = await authService.register(form);
      setStatus('success');
      // Đăng ký không còn trả token: phải xác minh email OTP trước khi đăng nhập.
      setTimeout(
        () =>
          navigate(`/verify-email?email=${encodeURIComponent(pending.email)}`, {
            state: { from: redirectTo },
          }),
        600
      );
    } catch (err) {
      setErrors(getApiErrors(err, t('registerFailedDefault')));
      setStatus('idle');
    }
  }, [form, status, navigate, t, redirectTo]);

  const btnLabel =
    status === 'loading' ? t('registering') :
    status === 'success' ? t('registerSuccess2') :
    t('createAccount');

  return (
    <AuthPageLayout>
      <div className="lp-card">
        <AuthTabs active="register" />

        {errors.length > 0 && (
          <div className="lp-error lp-reveal lp-d3" style={{ marginTop: 20 }}>
            <span className="lp-error-icon"><AlertIcon /></span>
            <div>{errors.map((e, i) => <p key={i}>{e}</p>)}</div>
          </div>
        )}

        <form className="lp-form" onSubmit={handleSubmit} noValidate>
          <div className="lp-reveal lp-d4">
            <label className="lp-field-label" htmlFor="rp-firstName">{t('firstName')}</label>
            <div className="lp-input">
              <span className="lp-input-lead"><UserIcon /></span>
              <input id="rp-firstName" type="text" name="firstName" autoComplete="given-name"
                placeholder="John" value={form.firstName}
                onChange={handleChange} required />
            </div>
          </div>

          <div className="lp-reveal lp-d5">
            <label className="lp-field-label" htmlFor="rp-lastName">{t('lastName')}</label>
            <div className="lp-input">
              <span className="lp-input-lead"><UserIcon /></span>
              <input id="rp-lastName" type="text" name="lastName" autoComplete="family-name"
                placeholder="Doe" value={form.lastName}
                onChange={handleChange} required />
            </div>
          </div>

          <div className="lp-reveal lp-d5">
            <label className="lp-field-label" htmlFor="rp-email">{t('email')}</label>
            <div className="lp-input">
              <span className="lp-input-lead"><MailIcon /></span>
              <input id="rp-email" type="email" name="email" inputMode="email" autoComplete="email"
                placeholder="you@example.com" value={form.email}
                onChange={handleChange} required />
            </div>
          </div>

          <div className="lp-reveal lp-d6">
            <label className="lp-field-label" htmlFor="rp-password">{t('password')}</label>
            <div className="lp-input">
              <span className="lp-input-lead"><LockIcon /></span>
              <input id="rp-password" type={showPwd ? 'text' : 'password'} name="password"
                autoComplete="new-password" placeholder={t('passwordPlaceholder')} value={form.password}
                onChange={handleChange} required minLength={6} />
              <button className="lp-eye" type="button"
                aria-label={showPwd ? t('hidePassword') : t('showPassword')}
                onClick={() => setShowPwd((s) => !s)}>
                <EyeIcon off={showPwd} />
              </button>
            </div>
          </div>

          <button
            className={`lp-submit lp-reveal lp-d7${status === 'success' ? ' success' : ''}`}
            type="submit" disabled={status === 'loading'}>
            <span className="lp-submit-inner">
              {status === 'loading' && <span className="lp-spinner" />}
              <span>{btnLabel}</span>
              {status === 'idle' && <ArrowIcon className="lp-arrow" />}
            </span>
          </button>

        </form>

        <div className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-amber-200/70 bg-amber-50 px-2.5 py-1.5 text-center text-[11px] text-amber-800 sm:mt-5 sm:px-3 sm:py-2 sm:text-xs">
          <span aria-hidden="true">🎁</span>
          <span>{t('memberPerk')}</span>
        </div>
      </div>
    </AuthPageLayout>
  );
}
