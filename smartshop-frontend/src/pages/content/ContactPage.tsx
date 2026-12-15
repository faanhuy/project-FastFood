import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FiClock, FiMail, FiMapPin, FiPhone } from 'react-icons/fi';
import Navbar from '../../components/Navbar';
import Footer from '../../components/Footer';
import { usePageMeta } from '../../hooks/usePageMeta';
import { storeService } from '../../services/storeService';
import type { Store } from '../../types/store';

export default function ContactPage() {
  const { t } = useTranslation('content');
  const { t: tCommon } = useTranslation('common');
  const [stores, setStores] = useState<Store[]>([]);

  usePageMeta({ title: t('contact.title') });

  useEffect(() => {
    storeService
      .getStores()
      .then(setStores)
      .catch(() => setStores([]));
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <h1 className="text-2xl font-bold text-gray-900">{t('contact.title')}</h1>
        <p className="mt-2 text-sm text-gray-500">{t('contact.subtitle')}</p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <div className="flex items-start gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
            <FiPhone className="mt-0.5 shrink-0 text-rose-500" aria-hidden />
            <div>
              <p className="text-xs font-semibold uppercase text-gray-400">{t('contact.hotline')}</p>
              <a href={`tel:${tCommon('footerPhone').replace(/\s/g, '')}`} className="text-sm font-medium text-gray-800">
                {tCommon('footerPhone')}
              </a>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
            <FiMail className="mt-0.5 shrink-0 text-rose-500" aria-hidden />
            <div>
              <p className="text-xs font-semibold uppercase text-gray-400">{t('contact.email')}</p>
              <a href={`mailto:${tCommon('footerEmail')}`} className="break-all text-sm font-medium text-gray-800">
                {tCommon('footerEmail')}
              </a>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
            <FiClock className="mt-0.5 shrink-0 text-rose-500" aria-hidden />
            <div>
              <p className="text-xs font-semibold uppercase text-gray-400">{t('contact.hours')}</p>
              <p className="text-sm text-gray-700">{t('contact.hoursValue')}</p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
            <FiMapPin className="mt-0.5 shrink-0 text-rose-500" aria-hidden />
            <div>
              <p className="text-xs font-semibold uppercase text-gray-400">{t('contact.address')}</p>
              <p className="text-sm text-gray-700">{tCommon('footerAddress')}</p>
            </div>
          </div>
        </div>

        <h2 className="mt-8 text-lg font-bold text-gray-900">{t('contact.branchesTitle')}</h2>
        {stores.length === 0 ? (
          <p className="mt-2 text-sm text-gray-500">{t('contact.noBranches')}</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {stores.map((store) => (
              <li
                key={store.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-gray-100 bg-white p-4 text-sm shadow-sm"
              >
                <div>
                  <p className="font-semibold text-gray-800">{store.name}</p>
                  <p className="text-gray-500">{store.address}</p>
                </div>
                {store.phone && (
                  <a href={`tel:${store.phone}`} className="shrink-0 text-rose-600">
                    {store.phone}
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}

        <Link
          to="/feedback"
          className="mt-8 inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
        >
          {tCommon('feedback')} →
        </Link>
      </main>
      <Footer />
    </div>
  );
}
