import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import router from './router';
import ErrorBoundary from './components/common/ErrorBoundary';
import GlobalSignalR from './components/GlobalSignalR';
import ChatWidget from './components/ChatWidget';
import { InstallPrompt } from './components/InstallPrompt';
import { bootstrapAuth } from './services/api';
import i18n from './i18n';

export default function App() {
  // Access token chỉ nằm trong memory; refresh token là HttpOnly cookie. Lúc mở app
  // thử khôi phục phiên một lần, trong lúc chờ router hiển thị loading thay vì
  // văng về /login oan.
  useEffect(() => {
    void bootstrapAuth();
  }, []);

  // Screen reader và SEO đọc đúng ngôn ngữ đang chọn (index.html mặc định vi).
  useEffect(() => {
    const syncLang = (lng: string) => {
      document.documentElement.lang = lng;
    };
    syncLang(i18n.language);
    i18n.on('languageChanged', syncLang);
    return () => i18n.off('languageChanged', syncLang);
  }, []);

  return (
    <>
      <GlobalSignalR />
      <ErrorBoundary>
        <RouterProvider router={router} />
      </ErrorBoundary>
      <ChatWidget />
      <InstallPrompt />
      <Toaster position="top-right" toastOptions={{ duration: 3000 }} />
    </>
  );
}
