import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FiMail, FiPhone, FiMapPin, FiGithub } from 'react-icons/fi';
import { siteConfig } from '../config/site';

export default function Footer() {
  const { t } = useTranslation('common');
  const contact = siteConfig.contact;
  return (
    <footer className="mt-auto bg-gradient-to-b from-[#1f1715] via-[#1a1412] to-[#141110] text-stone-300">
      <div className="h-1 w-full bg-gradient-to-r from-rose-600 via-amber-400 to-rose-500" aria-hidden="true" />
      <div className="mx-auto max-w-7xl px-4 py-12">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-4 md:gap-8">

          {/* Brand */}
          <div className="md:col-span-1">
            <div className="mb-4 flex items-center gap-2.5">
              <img src="/logo-fastfood.png" alt="SmartShop" className="h-10 w-10 rounded-xl object-contain" width="40" height="40" loading="lazy" decoding="async" />
              <span className="text-xl font-extrabold tracking-tight text-white">SmartShop</span>
            </div>
            <p className="max-w-xs text-sm leading-relaxed text-stone-400">
              {t('footerDescription')}
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-stone-200 backdrop-blur">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
              <span>{t('footerBranding')}</span>
            </div>
          </div>

          {/* Shop */}
          <div>
            <h4 className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-stone-100">{t('menuSection')}</h4>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/products" className="transition-colors hover:text-amber-300">{t('allItems')}</Link></li>
              <li><Link to="/stores" className="transition-colors hover:text-amber-300">{t('branchLocator')}</Link></li>
              <li><Link to="/products?sort=newest" className="transition-colors hover:text-amber-300">{t('newCombos')}</Link></li>
              <li><Link to="/cart" className="transition-colors hover:text-amber-300">{t('cartItems')}</Link></li>
              <li><Link to="/checkout" className="transition-colors hover:text-amber-300">{t('confirmOrder')}</Link></li>
            </ul>
          </div>

          {/* Support */}
          <div>
            <h4 className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-stone-100">{t('supportSection')}</h4>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/faq" className="transition-colors hover:text-amber-300">{t('faq')}</Link></li>
              <li><Link to="/policies/shipping" className="transition-colors hover:text-amber-300">{t('shippingPolicy')}</Link></li>
              <li><Link to="/policies/returns" className="transition-colors hover:text-amber-300">{t('returnPolicy')}</Link></li>
              <li><Link to="/policies/privacy" className="transition-colors hover:text-amber-300">{t('privacyPolicy')}</Link></li>
              <li><Link to="/policies/terms" className="transition-colors hover:text-amber-300">{t('termsPolicy')}</Link></li>
              <li><Link to="/contact" className="transition-colors hover:text-amber-300">{t('contactUs')}</Link></li>
              <li><Link to="/feedback" className="transition-colors hover:text-amber-300">{t('feedback')}</Link></li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h4 className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-stone-100">{t('contactSection')}</h4>
            <ul className="space-y-3 text-sm">
              <li className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-800 text-amber-300"><FiMail size={14} aria-hidden="true" /></span>
                <span>{contact.email || t('footerEmail')}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-800 text-amber-300"><FiPhone size={14} aria-hidden="true" /></span>
                <span>{contact.phone || t('footerPhone')}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-800 text-amber-300"><FiMapPin size={14} aria-hidden="true" /></span>
                <span>{contact.address || t('footerAddress')}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-800 text-amber-300"><FiGithub size={14} aria-hidden="true" /></span>
                <a
                  href={contact.github}
                  target="_blank"
                  rel="noreferrer"
                  className="transition-colors hover:text-amber-300"
                >
                  GitHub
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-stone-500 sm:flex-row">
          <span>© {new Date().getFullYear()} SmartShop. {t('footerTagline')}</span>
          <span className="text-stone-500">{t('footerBuiltWith')}</span>
        </div>
      </div>
    </footer>
  );
}


