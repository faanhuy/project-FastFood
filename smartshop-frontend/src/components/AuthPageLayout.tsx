import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useLanguageStore } from '../store/useLanguageStore';
import '../pages/LoginPage.css';

const LANGS = [
  { code: 'vi' as const, label: 'Vietnamese', flag: '★', flagClass: '' },
  { code: 'en' as const, label: 'English', flag: 'EN', flagClass: 'en' },
];

const ChevronIcon = ({ className }: { className?: string }) => (
  <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none">
    <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/* ── Language Switcher (glass style for dark backdrop) ── */
function LangSwitcher() {
  const { language, setLanguage } = useLanguageStore();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = LANGS.find((l) => l.code === language) ?? LANGS[0];

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, []);

  return (
    <div className={`lp-lang${open ? ' open' : ''}`} ref={ref}>
      <button
        className="lp-lang-btn"
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
      >
        <span className={`lp-flag${current.flagClass ? ' ' + current.flagClass : ''}`}>{current.flag}</span>
        <span>{current.label}</span>
        <ChevronIcon className="lp-chev" />
      </button>
      <div className="lp-lang-menu">
        {LANGS.map((l) => (
          <button
            key={l.code}
            type="button"
            className={`lp-lang-item${l.code === language ? ' active' : ''}`}
            onClick={() => { setLanguage(l.code); setOpen(false); }}
          >
            <span className={`lp-flag${l.flagClass ? ' ' + l.flagClass : ''}`}>{l.flag}</span>
            {l.label}
          </button>
        ))}
      </div>
    </div>
  );
}

interface Props {
  children: React.ReactNode;
}

export default function AuthPageLayout({ children }: Props) {
  const { t } = useTranslation('auth');
  const year = new Date().getFullYear();

  return (
    <div className="relative min-h-screen overflow-x-hidden font-sans">
      {/* Full-viewport food backdrop + cinematic dark warm overlay */}
      <div className="fixed inset-0 h-full w-full" aria-hidden="true">
        <img
          src="/images/hero-bg.png"
          alt=""
          className="h-full w-full scale-105 object-cover"
          loading="eager"
          decoding="async"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-black/70 via-rose-950/65 to-black/75 backdrop-blur-[3px]" />
      </div>

      <div className="relative z-10 flex min-h-screen flex-col">
        {/* Glass top bar */}
        <div className="lp-auth-topbar flex items-center justify-between gap-3 px-4 pt-4 sm:px-8 sm:pt-6">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/15 px-4 py-2 text-sm font-medium text-white backdrop-blur-md transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            ← {t('backToHome')}
          </Link>
          <LangSwitcher />
        </div>

        {/* Floating glass card */}
        <div className="flex flex-1 items-start justify-center px-4 py-2 sm:items-center sm:py-8">
          <div className="mx-auto w-full max-w-[440px] rounded-3xl border border-white/40 bg-white/95 p-4 shadow-[0_25px_70px_-15px_rgba(0,0,0,0.5)] backdrop-blur-xl sm:p-8">
            {/* Card header: official logo + tagline */}
            <div className="lp-auth-card-head mb-3 text-center sm:mb-5">
              <Link to="/" className="inline-flex flex-col items-center gap-1 sm:gap-1.5" aria-label="SmartShop">
                <img
                  src="/logo-fastfood.png"
                  alt=""
                  className="lp-auth-logo h-9 w-9 rounded-2xl object-contain drop-shadow-[0_10px_20px_rgba(225,29,72,0.25)] sm:h-12 sm:w-12"
                  width="48"
                  height="48"
                  decoding="async"
                />
                <span className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-2xl">SmartShop</span>
              </Link>
              <p className="mt-0.5 text-[11px] text-slate-500 sm:mt-1 sm:text-sm">{t('cardTagline')}</p>
            </div>

            {children}
          </div>
        </div>

        <p className="pb-4 text-center text-xs text-white/75 sm:pb-6">
          © {year} SmartShop
        </p>
      </div>
    </div>
  );
}
