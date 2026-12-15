import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import toast from 'react-hot-toast'
import i18n from './i18n'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((registration) => {
          // SW mới đã cài nhưng đang chờ: để user chủ động cập nhật,
          // tránh reload giữa lúc đang thanh toán.
          const promptUpdate = (worker: ServiceWorker | null) => {
            if (!worker) return;
            toast(
              (instance) => (
                <span className="flex items-center gap-3 text-sm">
                  {i18n.t('updateAvailable')}
                  <button
                    type="button"
                    className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white"
                    onClick={() => {
                      worker.postMessage({ type: 'SKIP_WAITING' });
                      toast.dismiss(instance.id);
                    }}
                  >
                    {i18n.t('reload')}
                  </button>
                </span>
              ),
              { duration: Infinity },
            );
          };

          if (registration.waiting) promptUpdate(registration.waiting);

          registration.addEventListener('updatefound', () => {
            const installing = registration.installing;
            installing?.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                promptUpdate(installing);
              }
            });
          });
        })
        .catch(() => {});

      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });
    });
  } else {
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      registrations.forEach((reg) => reg.unregister());
    });
  }
}
