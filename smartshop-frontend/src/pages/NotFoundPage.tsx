import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

export default function NotFoundPage() {
  const { t } = useTranslation('common');

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <Navbar />
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-20 text-center">
        <p className="text-6xl font-black text-rose-600">404</p>
        <h1 className="text-xl font-bold text-gray-900">{t('notFoundTitle')}</h1>
        <p className="max-w-md text-sm text-gray-500">{t('notFoundDesc')}</p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
          >
            {t('backHome')}
          </Link>
          <Link
            to="/products"
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100"
          >
            {t('viewAll')}
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
