import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import i18n from '../i18n';

export type Language = 'vi' | 'en';

interface LanguageState {
  language: Language;
  setLanguage: (lang: Language) => void;
}

// Đổi ngôn ngữ i18n + thuộc tính lang của <html> (cho screen reader / PWA).
function applyLanguage(lang: Language) {
  void i18n.changeLanguage(lang);
  document.documentElement.lang = lang;
}

export const useLanguageStore = create<LanguageState>()(
  persist(
    (set) => ({
      language: (i18n.language === 'en' ? 'en' : 'vi') as Language,
      setLanguage: (lang) => {
        applyLanguage(lang);
        set({ language: lang });
      },
    }),
    {
      name: 'smartshop-driver-language',
      onRehydrateStorage: () => (state) => {
        if (state?.language) applyLanguage(state.language);
      },
    }
  )
);
