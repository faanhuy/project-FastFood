import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Navbar from '../../components/Navbar';
import Footer from '../../components/Footer';
import { usePageMeta } from '../../hooks/usePageMeta';

const POLICY_SLUGS = ['shipping', 'returns', 'privacy', 'terms'] as const;
type PolicySlug = (typeof POLICY_SLUGS)[number];

const isPolicySlug = (value: string | undefined): value is PolicySlug =>
  POLICY_SLUGS.includes(value as PolicySlug);

export default function PolicyPage() {
  const { slug } = useParams<{ slug: string }>();
  const { t } = useTranslation('content');
  const valid = isPolicySlug(slug);

  usePageMeta({
    title: valid ? t(`policies.${slug}.title`) : t('policyNotFound'),
  });

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        {valid ? (
          <article className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm sm:p-8">
            <h1 className="text-2xl font-bold text-gray-900">{t(`policies.${slug}.title`)}</h1>
            <div className="mt-4 space-y-4 text-sm leading-relaxed text-gray-600">
              {t(`policies.${slug}.body`)
                .split('\n\n')
                .map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
            </div>
          </article>
        ) : (
          <div className="py-16 text-center">
            <p className="text-lg font-semibold text-gray-800">{t('policyNotFound')}</p>
            <Link to="/" className="mt-3 inline-block text-sm font-semibold text-rose-600">
              ← {t('common:backHome')}
            </Link>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
