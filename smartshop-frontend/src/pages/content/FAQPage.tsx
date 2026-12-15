import { useTranslation } from 'react-i18next';
import Navbar from '../../components/Navbar';
import Footer from '../../components/Footer';
import { usePageMeta } from '../../hooks/usePageMeta';

const FAQ_KEYS = ['ordering', 'payment', 'cancel', 'returns', 'points'] as const;

export default function FAQPage() {
  const { t } = useTranslation('content');
  usePageMeta({ title: t('faq.title'), description: t('faq.subtitle') });

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <h1 className="text-2xl font-bold text-gray-900">{t('faq.title')}</h1>
        <p className="mt-2 text-sm text-gray-500">{t('faq.subtitle')}</p>

        <div className="mt-6 space-y-3">
          {FAQ_KEYS.map((key) => (
            <details
              key={key}
              className="group rounded-xl border border-gray-100 bg-white p-4 shadow-sm"
            >
              <summary className="cursor-pointer list-none text-sm font-semibold text-gray-800 marker:hidden">
                <span className="flex items-center justify-between gap-3">
                  {t(`faq.items.${key}.q`)}
                  <span className="text-gray-400 transition-transform group-open:rotate-45" aria-hidden>
                    +
                  </span>
                </span>
              </summary>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-gray-600">
                {t(`faq.items.${key}.a`)}
              </p>
            </details>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}
