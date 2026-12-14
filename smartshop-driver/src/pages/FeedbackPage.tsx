import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import {
  FiAlertCircle,
  FiArrowLeft,
  FiMessageSquare,
  FiPackage,
  FiRefreshCw,
  FiSend,
  FiStar,
} from 'react-icons/fi';
import { feedbackService } from '../services/feedbackService';
import type { FeedbackCategory, FeedbackDto, FeedbackStatus } from '../types/feedback';
import { formatRelative } from '../utils/format';
import { getApiErrorMessage } from '../utils/apiError';

const CATEGORIES: FeedbackCategory[] = [
  'AppIssue',
  'ShipmentInfo',
  'CustomerContact',
  'CodPayment',
  'Safety',
  'WorkingConditions',
  'DriverSuggestion',
  'Other',
];

const RATINGS = [1, 2, 3, 4, 5] as const;
const MESSAGE_MIN = 10;
const MESSAGE_MAX = 2000;
const SUBJECT_MAX = 200;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const STATUS_BADGE: Record<FeedbackStatus, string> = {
  New: 'bg-blue-50 text-blue-700 ring-blue-200',
  InReview: 'bg-amber-50 text-amber-700 ring-amber-200',
  Resolved: 'bg-green-50 text-green-700 ring-green-200',
  Rejected: 'bg-red-50 text-red-600 ring-red-200',
};

const shortId = (id: string) => id.slice(0, 8);

export default function FeedbackPage() {
  const { t } = useTranslation('driver');
  const [searchParams] = useSearchParams();
  const shipmentId = searchParams.get('shipmentId')?.trim() || undefined;

  const [category, setCategory] = useState<FeedbackCategory>('AppIssue');
  const [rating, setRating] = useState<number | null>(null);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [items, setItems] = useState<FeedbackDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadMine = useCallback(async () => {
    try {
      setItems(await feedbackService.getMine());
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const refresh = () => {
    setLoading(true);
    void loadMine();
  };

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      try {
        const data = await feedbackService.getMine();
        if (cancelled) return;
        setItems(data);
        setLoadError(false);
      } catch {
        if (!cancelled) setLoadError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  const trimmedMessage = message.trim();
  const trimmedEmail = contactEmail.trim();
  const emailValid = trimmedEmail === '' || EMAIL_PATTERN.test(trimmedEmail);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    if (trimmedMessage.length < MESSAGE_MIN) {
      toast.error(t('feedback.messageTooShort', { min: MESSAGE_MIN }));
      return;
    }
    if (!emailValid) {
      toast.error(t('feedback.contactEmailInvalid'));
      return;
    }

    setSubmitting(true);
    try {
      const created = await feedbackService.submit({
        source: 'DriverApp',
        category,
        message: trimmedMessage,
        subject: subject.trim() || undefined,
        rating: rating ?? undefined,
        contactPhone: contactPhone.trim() || undefined,
        contactEmail: trimmedEmail || undefined,
        shipmentId,
      });

      setItems((previous) => [created, ...previous]);
      setMessage('');
      setSubject('');
      setRating(null);
      setContactPhone('');
      setContactEmail('');
      toast.success(t('feedback.submitSuccess'));
    } catch (err) {
      toast.error(getApiErrorMessage(err, t('feedback.submitFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2">
        <Link
          to="/profile"
          aria-label={t('back')}
          className="flex size-9 items-center justify-center rounded-full bg-white text-text-muted ring-1 ring-border"
        >
          <FiArrowLeft size={18} aria-hidden />
        </Link>
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold text-text">{t('feedback.title')}</h2>
          <p className="truncate text-xs text-text-muted">{t('feedback.subtitle')}</p>
        </div>
      </div>

      <form
        noValidate
        onSubmit={(event) => {
          void submit(event);
        }}
        className="space-y-4 rounded-2xl bg-white p-4 shadow-card ring-1 ring-border"
      >
        {shipmentId && (
          <div className="flex items-center gap-2 rounded-xl bg-primary-soft px-3 py-2 text-xs font-medium text-primary ring-1 ring-primary/20">
            <FiPackage className="shrink-0" aria-hidden />
            <span className="truncate">
              {t('feedback.shipmentChip', { id: shortId(shipmentId) })}
            </span>
          </div>
        )}

        <label className="block">
          <span className="mb-1 block text-xs text-text-muted">{t('feedback.categoryLabel')}</span>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value as FeedbackCategory)}
            className="min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-text outline-none focus:border-primary"
          >
            {CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {t(`feedback.categories.${value}`)}
              </option>
            ))}
          </select>
        </label>

        <div>
          <span className="mb-1 block text-xs text-text-muted">{t('feedback.ratingLabel')}</span>
          <div className="flex items-center gap-1" role="group" aria-label={t('feedback.ratingLabel')}>
            {RATINGS.map((value) => {
              const active = rating !== null && value <= rating;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={rating === value}
                  aria-label={t('feedback.ratingValue', { rating: value, max: 5 })}
                  onClick={() => setRating(rating === value ? null : value)}
                  className={`flex size-11 items-center justify-center rounded-xl ring-1 transition-colors ${
                    active
                      ? 'bg-amber-50 text-amber-500 ring-amber-200'
                      : 'bg-surface text-text-muted ring-border'
                  }`}
                >
                  <FiStar size={20} className={active ? 'fill-current' : ''} aria-hidden />
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-[11px] text-text-muted">{t('feedback.ratingHint')}</p>
        </div>

        <label className="block">
          <span className="mb-1 block text-xs text-text-muted">{t('feedback.subjectLabel')}</span>
          <input
            type="text"
            value={subject}
            maxLength={SUBJECT_MAX}
            onChange={(event) => setSubject(event.target.value)}
            placeholder={t('feedback.subjectPlaceholder')}
            className="min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary"
          />
        </label>

        <label className="block">
          <span className="mb-1 flex items-center justify-between gap-2 text-xs text-text-muted">
            <span>{t('feedback.messageLabel')}</span>
            <span>{t('feedback.messageCount', { count: message.length, max: MESSAGE_MAX })}</span>
          </span>
          <textarea
            value={message}
            rows={5}
            minLength={MESSAGE_MIN}
            maxLength={MESSAGE_MAX}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={t('feedback.messagePlaceholder')}
            className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary"
          />
        </label>

        <div className="grid grid-cols-1 gap-3">
          <label className="block">
            <span className="mb-1 block text-xs text-text-muted">
              {t('feedback.contactPhoneLabel')}
            </span>
            <input
              type="tel"
              inputMode="tel"
              value={contactPhone}
              onChange={(event) => setContactPhone(event.target.value)}
              className="min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-text outline-none focus:border-primary"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs text-text-muted">
              {t('feedback.contactEmailLabel')}
            </span>
            <input
              type="email"
              inputMode="email"
              value={contactEmail}
              onChange={(event) => setContactEmail(event.target.value)}
              aria-invalid={!emailValid}
              className="min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-text outline-none focus:border-primary"
            />
            {!emailValid && (
              <span className="mt-1 block text-xs text-red-600">
                {t('feedback.contactEmailInvalid')}
              </span>
            )}
          </label>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity disabled:opacity-60"
        >
          <FiSend aria-hidden />
          {submitting ? t('feedback.submitting') : t('feedback.submit')}
        </button>
      </form>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-text">{t('feedback.historyTitle')}</h3>
          {!loading && (
            <button
              type="button"
              onClick={refresh}
              aria-label={t('refresh')}
              className="flex size-9 items-center justify-center rounded-full bg-white text-text-muted ring-1 ring-border active:bg-surface-muted"
            >
              <FiRefreshCw size={15} aria-hidden />
            </button>
          )}
        </div>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 2 }).map((_, index) => (
              <div
                key={index}
                className="h-24 animate-pulse rounded-2xl bg-white ring-1 ring-border"
              />
            ))}
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl bg-white py-10 text-text-muted ring-1 ring-border">
            <FiAlertCircle size={28} aria-hidden />
            <p className="text-sm">{t('feedback.historyLoadFailed')}</p>
            <button
              type="button"
              onClick={refresh}
              className="rounded-full bg-primary-soft px-4 py-2 text-sm font-semibold text-primary ring-1 ring-primary/20"
            >
              {t('feedback.retry')}
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl bg-white py-10 text-text-muted ring-1 ring-border">
            <FiMessageSquare size={28} aria-hidden />
            <p className="text-sm">{t('feedback.historyEmpty')}</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {items.map((item) => {
              const itemRating = item.rating;
              return (
                <li
                  key={item.id}
                  className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-border"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-text">
                      {t(`feedback.categories.${item.category}`)}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ${STATUS_BADGE[item.status]}`}
                    >
                      {t(`feedback.status.${item.status}`)}
                    </span>
                  </div>

                  {itemRating !== null && (
                    <span
                      className="mt-1 flex items-center gap-0.5 text-amber-500"
                      aria-label={t('feedback.ratingValue', { rating: itemRating, max: 5 })}
                    >
                      {RATINGS.map((value) => (
                        <FiStar
                          key={value}
                          size={13}
                          className={value <= itemRating ? 'fill-current' : 'text-border'}
                          aria-hidden
                        />
                      ))}
                    </span>
                  )}

                  <p className="mt-2 whitespace-pre-line break-words text-sm text-text">
                    {item.message}
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-text-muted">
                    <span>{formatRelative(item.createdAt)}</span>
                    {item.shipmentId && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5">
                        <FiPackage size={11} aria-hidden />
                        {t('feedback.shipmentChip', { id: shortId(item.shipmentId) })}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </section>
  );
}
