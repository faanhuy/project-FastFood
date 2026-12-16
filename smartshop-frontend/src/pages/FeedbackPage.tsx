import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FiMessageSquare } from 'react-icons/fi';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import FeedbackForm from '../components/feedback/FeedbackForm';
import { useAuthStore } from '../store/authStore';
import feedbackService from '../services/feedbackService';
import type { FeedbackDto } from '../types/feedback';
import { FEEDBACK_STATUS_BADGE } from '../types/feedback';
import { formatDateTime } from '../utils/formatters';
import { usePageMeta } from '../hooks/usePageMeta';

export default function FeedbackPage() {
  const { t } = useTranslation('feedback');
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get('orderId') ?? undefined;
  const { isAuthenticated } = useAuthStore();

  const [mine, setMine] = useState<FeedbackDto[]>([]);
  const [loading, setLoading] = useState(false);

  usePageMeta({ title: t('page.title'), description: t('page.subtitle') });

  const loadMine = useCallback(async () => {
    if (!isAuthenticated) {
      setMine([]);
      return;
    }
    setLoading(true);
    try {
      const items = await feedbackService.getMine();
      setMine(items);
    } catch {
      setMine([]);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void loadMine();
  }, [loadMine]);

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <h1 className="text-2xl font-bold text-gray-900">{t('page.title')}</h1>
        <p className="mt-2 text-sm text-gray-500">{t('page.subtitle')}</p>

        <div className="mt-6">
          <FeedbackForm orderId={orderId} onSubmitted={() => void loadMine()} />
        </div>

        {isAuthenticated && (
          <section className="mt-10">
            <h2 className="text-lg font-semibold text-gray-900">{t('page.myFeedback')}</h2>

            {loading ? (
              <p className="mt-3 text-sm text-gray-500">{t('common:loading')}</p>
            ) : mine.length === 0 ? (
              <div className="mt-3 rounded-2xl border border-gray-100 bg-white p-8 text-center text-sm text-gray-500">
                <FiMessageSquare className="mx-auto mb-2 text-gray-300" size={28} />
                {t('page.noFeedback')}
              </div>
            ) : (
              <ul className="mt-3 space-y-3">
                {mine.map((item) => (
                  <li key={item.id} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-800">
                          {item.subject || t(`categories.${item.category}`)}
                        </p>
                        <p className="mt-0.5 text-xs text-gray-400">
                          {t(`categories.${item.category}`)} · {formatDateTime(item.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                          FEEDBACK_STATUS_BADGE[item.status]
                        }`}
                      >
                        {t(`status.${item.status}`)}
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-3 text-sm text-gray-600">{item.message}</p>
                    {item.adminNote && (
                      <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                        <span className="font-medium">{t('page.adminNote')}: </span>
                        {item.adminNote}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
