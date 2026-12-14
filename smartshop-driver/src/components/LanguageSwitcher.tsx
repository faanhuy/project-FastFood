import { useTranslation } from 'react-i18next';
import { useLanguageStore, type Language } from '../store/languageStore';

const LANGUAGES: { code: Language; label: string }[] = [
  { code: 'vi', label: 'Tiếng Việt' },
  { code: 'en', label: 'English' },
];

export default function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { t } = useTranslation('driver');
  const { language, setLanguage } = useLanguageStore();

  return (
    <div
      role="group"
      aria-label={t('language')}
      className={`inline-flex rounded-full bg-surface-muted p-0.5 ring-1 ring-border ${className}`}
    >
      {LANGUAGES.map((item) => (
        <button
          key={item.code}
          type="button"
          onClick={() => setLanguage(item.code)}
          aria-pressed={language === item.code}
          className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
            language === item.code
              ? 'bg-white text-primary shadow-sm'
              : 'text-text-muted'
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
