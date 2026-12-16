import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FiCheckCircle, FiStar } from 'react-icons/fi';
import { useAuthStore } from '../../store/authStore';
import feedbackService from '../../services/feedbackService';
import { getApiError } from '../../utils/errorHandler';
import { WEB_FEEDBACK_CATEGORIES } from '../../types/feedback';
import type { FeedbackCategory, SubmitFeedbackRequest } from '../../types/feedback';

interface FeedbackFormProps {
  orderId?: string;
  onSubmitted?: () => void;
  compact?: boolean;
}

const MESSAGE_MIN = 10;
const MESSAGE_MAX = 2000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function FeedbackForm({ orderId, onSubmitted, compact }: FeedbackFormProps) {
  const { t } = useTranslation('feedback');
  const { isAuthenticated, user } = useAuthStore();

  const [category, setCategory] = useState<FeedbackCategory>('GeneralExperience');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [rating, setRating] = useState(0);
  const [contactEmail, setContactEmail] = useState(user?.email ?? '');
  const [contactPhone, setContactPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const resetAfterSuccess = () => {
    setSubject('');
    setMessage('');
    setRating(0);
    setSubmitted(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedMessage = message.trim();
    if (!trimmedMessage) {
      toast.error(t('errors.messageRequired'));
      return;
    }
    if (trimmedMessage.length < MESSAGE_MIN) {
      toast.error(t('errors.messageTooShort', { min: MESSAGE_MIN }));
      return;
    }
    if (trimmedMessage.length > MESSAGE_MAX) {
      toast.error(t('errors.messageTooLong', { max: MESSAGE_MAX }));
      return;
    }
    const trimmedEmail = contactEmail.trim();
    if (trimmedEmail && !EMAIL_PATTERN.test(trimmedEmail)) {
      toast.error(t('errors.emailInvalid'));
      return;
    }

    const payload: SubmitFeedbackRequest = {
      source: 'Web',
      category,
      message: trimmedMessage,
      pageUrl: window.location.pathname,
    };
    if (subject.trim()) payload.subject = subject.trim();
    if (rating > 0) payload.rating = rating;
    if (trimmedEmail) payload.contactEmail = trimmedEmail;
    if (contactPhone.trim()) payload.contactPhone = contactPhone.trim();
    if (orderId) payload.orderId = orderId;

    setSubmitting(true);
    try {
      await feedbackService.submit(payload);
      toast.success(t('form.successToast'));
      setSubmitted(true);
      setSubject('');
      setMessage('');
      setRating(0);
      onSubmitted?.();
    } catch (err) {
      toast.error(getApiError(err, t('errors.submitFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div
        className={`rounded-2xl border border-green-100 bg-green-50 text-center ${
          compact ? 'p-6' : 'p-10'
        }`}
      >
        <FiCheckCircle className="mx-auto text-green-500" size={40} />
        <h3 className="mt-3 text-lg font-semibold text-gray-900">{t('form.successTitle')}</h3>
        <p className="mt-1 text-sm text-gray-600">{t('form.successMessage')}</p>
        <button
          type="button"
          onClick={resetAfterSuccess}
          className="mt-5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700"
        >
          {t('form.sendAnother')}
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-2xl border border-gray-100 bg-white shadow-sm ${
        compact ? 'p-4' : 'p-6'
      }`}
    >
      <div className="mb-5">
        <h2 className="text-lg font-semibold text-gray-900">{t('form.title')}</h2>
        <p className="mt-1 text-sm text-gray-500">{t('form.subtitle')}</p>
        {orderId && (
          <p className="mt-2 inline-block rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-600">
            {t('form.orderContext', { orderId })}
          </p>
        )}
      </div>

      <div className="space-y-4">
        <div>
          <label htmlFor="feedback-category" className="mb-1.5 block text-sm font-medium text-gray-700">
            {t('form.category')} <span className="text-rose-500">*</span>
          </label>
          <select
            id="feedback-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
            className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
          >
            {WEB_FEEDBACK_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {t(`categories.${item}`)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="feedback-subject" className="mb-1.5 block text-sm font-medium text-gray-700">
            {t('form.subject')}
          </label>
          <input
            id="feedback-subject"
            type="text"
            value={subject}
            maxLength={200}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={t('form.subjectPlaceholder')}
            className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
          />
        </div>

        <div>
          <label htmlFor="feedback-message" className="mb-1.5 block text-sm font-medium text-gray-700">
            {t('form.message')} <span className="text-rose-500">*</span>
          </label>
          <textarea
            id="feedback-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={compact ? 4 : 5}
            maxLength={MESSAGE_MAX}
            placeholder={t('form.messagePlaceholder')}
            className="w-full resize-none rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
          />
          <div className="mt-1 flex items-center justify-between text-xs text-gray-400">
            <span>{t('form.messageHint', { min: MESSAGE_MIN })}</span>
            <span>
              {t('form.charCount', { count: message.length, max: MESSAGE_MAX })}
            </span>
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-sm font-medium text-gray-700">{t('form.rating')}</span>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                aria-label={t('form.ratingStar', { star })}
                onClick={() => setRating((current) => (current === star ? 0 : star))}
                className={`text-2xl transition-colors ${
                  star <= rating ? 'text-yellow-400' : 'text-gray-300 hover:text-yellow-300'
                }`}
              >
                <FiStar fill={star <= rating ? 'currentColor' : 'none'} strokeWidth={1.5} />
              </button>
            ))}
            <span className="ml-2 text-xs text-gray-400">{t('form.ratingHint')}</span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="feedback-email" className="mb-1.5 block text-sm font-medium text-gray-700">
              {t('form.contactEmail')}
            </label>
            <input
              id="feedback-email"
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder={t('form.contactEmailPlaceholder')}
              className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
          <div>
            <label htmlFor="feedback-phone" className="mb-1.5 block text-sm font-medium text-gray-700">
              {t('form.contactPhone')}
            </label>
            <input
              id="feedback-phone"
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder={t('form.contactPhonePlaceholder')}
              className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
        </div>

        {!isAuthenticated && (
          <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-700">
            {t('form.guestHint')}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
        >
          {submitting ? t('form.submitting') : t('form.submit')}
        </button>
      </div>
    </form>
  );
}
