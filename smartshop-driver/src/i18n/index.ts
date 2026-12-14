import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import HttpBackend from 'i18next-http-backend';

// Ngôn ngữ được lưu bởi languageStore (zustand persist) → đọc lại trước khi init
// để lần render đầu tiên không bị nháy tiếng Việt.
function getPersistedLanguage(): 'vi' | 'en' {
  try {
    const raw = localStorage.getItem('smartshop-driver-language');
    if (raw) {
      const parsed = JSON.parse(raw) as { state?: { language?: string } };
      const lang = parsed?.state?.language;
      if (lang === 'vi' || lang === 'en') return lang;
    }
  } catch {
    // ignore parse errors
  }
  return 'vi';
}

i18n
  .use(HttpBackend)
  .use(initReactI18next)
  .init({
    lng: getPersistedLanguage(),
    fallbackLng: 'vi',
    supportedLngs: ['vi', 'en'],
    defaultNS: 'common',
    ns: ['common', 'driver'],
    backend: {
      loadPath: '/locales/{{lng}}/{{ns}}.json',
    },
    interpolation: {
      escapeValue: false,
    },
  });

export default i18n;
