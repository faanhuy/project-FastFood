import { useTranslation } from 'react-i18next';
import { FiMapPin, FiMessageSquare, FiNavigation, FiPhone, FiUser } from 'react-icons/fi';
import { initials } from '../../utils/initials';

interface RecipientCardProps {
  name: string;
  phone: string;
  address: string;
}

export default function RecipientCard({ name, phone, address }: RecipientCardProps) {
  const { t } = useTranslation('driver');
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

  return (
    <div className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-border">
      <div className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-base font-bold text-primary">
          {initials(name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-text">{name}</p>
          <p className="text-sm text-text-muted">{phone}</p>
        </div>
        <span className="ml-auto flex shrink-0 items-center gap-1 rounded-full bg-surface-muted px-2 py-1 text-[11px] font-medium text-text-muted ring-1 ring-border">
          <FiUser size={11} aria-hidden />
          {t('recipient')}
        </span>
      </div>

      <a
        href={mapUrl}
        target="_blank"
        rel="noreferrer"
        className="mt-3 flex items-start gap-2 rounded-xl bg-surface-muted p-3 text-sm text-text active:bg-primary-soft"
      >
        <FiMapPin className="mt-0.5 shrink-0 text-primary" aria-hidden />
        <span className="flex-1">{address}</span>
        <FiNavigation className="mt-0.5 shrink-0 text-primary" aria-hidden />
      </a>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <a
          href={`tel:${phone}`}
          className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-on-primary"
        >
          <FiPhone aria-hidden /> {t('call')}
        </a>
        <a
          href={`sms:${phone}`}
          className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary-soft text-sm font-semibold text-primary ring-1 ring-primary/20"
        >
          <FiMessageSquare aria-hidden /> {t('sms')}
        </a>
      </div>
    </div>
  );
}
