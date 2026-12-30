import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { FiImage, FiThumbsUp, FiTrash2 } from 'react-icons/fi';
import { useAuthStore } from '../store/authStore';
import { reviewService } from '../services/reviewService';
import { getApiError } from '../utils/errorHandler';
import { formatDate } from '../utils/formatters';
import type { ReviewDto } from '../types/review';
import StarRating from './common/StarRating';
import Pagination from './common/Pagination';

interface Props {
  productId: string;
}

const PAGE_SIZE = 5;
type ReviewFilter = 'all' | 'photos' | 1 | 2 | 3 | 4 | 5;

export default function ProductReviews({ productId }: Props) {
  const { t } = useTranslation(['product', 'toast', 'common']);
  const { isAuthenticated, user } = useAuthStore();

  const [allReviews, setAllReviews] = useState<ReviewDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [helpfulIds, setHelpfulIds] = useState<Set<string>>(() => new Set());
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [page, setPage] = useState(1);

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    try {
      // Một request cho cả điểm trung bình, phân bổ sao và lọc (giữ nguyên API hiện có).
      const result = await reviewService.getProductReviews(productId, 1, 1000);
      setAllReviews(result.items);
    } catch {
      // silent — reviews không critical
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    void loadReviews();
    setFilter('all');
    setPage(1);
  }, [loadReviews]);

  const myReview = allReviews.find(
    (r) => r.userFullName === `${user?.firstName} ${user?.lastName}`.trim()
  );

  const avgRating = useMemo(() => {
    if (allReviews.length === 0) return 0;
    return parseFloat((allReviews.reduce((s, r) => s + r.rating, 0) / allReviews.length).toFixed(1));
  }, [allReviews]);

  const distribution = useMemo(() => {
    const counts = [0, 0, 0, 0, 0];
    allReviews.forEach((r) => {
      const idx = Math.min(5, Math.max(1, Math.round(r.rating))) - 1;
      counts[idx] += 1;
    });
    return counts;
  }, [allReviews]);

  const filteredReviews = useMemo(() => {
    if (filter === 'all') return allReviews;
    if (filter === 'photos') return allReviews.filter((r) => r.imageUrls?.length > 0);
    return allReviews.filter((r) => r.rating === filter);
  }, [allReviews, filter]);

  const totalPages = Math.max(1, Math.ceil(filteredReviews.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visibleReviews = filteredReviews.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const handleFilter = (next: ReviewFilter) => {
    setFilter(next);
    setPage(1);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    const remaining = 5 - imageFiles.length;
    const toAdd = selected.slice(0, remaining);
    setImageFiles((prev) => [...prev, ...toAdd]);
    toAdd.forEach((f) => {
      const reader = new FileReader();
      reader.onload = (ev) => setImagePreviews((prev) => [...prev, ev.target?.result as string]);
      reader.readAsDataURL(f);
    });
    e.target.value = '';
  };

  const removeImage = (index: number) => {
    setImageFiles((prev) => prev.filter((_, i) => i !== index));
    setImagePreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim() || rating < 1) return;
    setSubmitting(true);
    try {
      const review = await reviewService.addReview({ productId, rating, comment: comment.trim() });

      if (imageFiles.length > 0) {
        setUploadingImages(true);
        try {
          await reviewService.uploadReviewImages(review.id, imageFiles);
        } catch (imgErr) {
          toast.error(getApiError(imgErr, t('toast:imageUploadPartialFail')));
        } finally {
          setUploadingImages(false);
        }
      }

      setComment('');
      setRating(5);
      setImageFiles([]);
      setImagePreviews([]);
      setFilter('all');
      setPage(1);
      await loadReviews();
      toast.success(t('toast:reviewSubmitted'));
    } catch (err) {
      toast.error(getApiError(err, t('toast:reviewSubmitFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (reviewId: string) => {
    setDeletingId(reviewId);
    try {
      await reviewService.deleteReview(reviewId);
      await loadReviews();
      toast.success(t('toast:reviewDeleted'));
    } catch {
      toast.error(t('toast:reviewDeleteFailed'));
    } finally {
      setDeletingId(null);
    }
  };

  const toggleHelpful = (id: string) => {
    setHelpfulIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const canSubmit = rating >= 1 && comment.trim().length > 0 && !submitting && !uploadingImages;
  const filterChips: { key: ReviewFilter; label: string }[] = [
    { key: 'all', label: t('reviewFilterAll') },
    { key: 'photos', label: t('reviewFilterWithImages') },
    ...([5, 4, 3, 2, 1] as const).map((star) => ({
      key: star as ReviewFilter,
      label: `${star}★`,
    })),
  ];

  return (
    <section id="reviews" className="mt-8 rounded-3xl border-2 border-white bg-surface p-4 shadow-[0_12px_32px_-18px_rgba(190,18,60,0.25)] sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2 className="text-base font-bold text-text sm:text-lg">{t('reviewsTitle')}</h2>
          <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary">
            {t('reviewCount', { count: allReviews.length })}
          </span>
        </div>
      </div>

      <div className="md:grid md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] md:items-start md:gap-6">
        {/* Cột trái: điểm trung bình, phân bổ sao, bộ lọc */}
        <div className="rounded-2xl border border-border bg-surface-muted/30 p-4 md:sticky md:top-4">
          <div className="flex items-center gap-3">
            <span className="text-4xl font-extrabold leading-none text-primary">
              {allReviews.length > 0 ? avgRating.toFixed(1) : '—'}
            </span>
            <div>
              <StarRating value={Math.round(avgRating)} />
              <p className="mt-1 text-xs text-text-muted">{t('reviewCount', { count: allReviews.length })}</p>
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            {[5, 4, 3, 2, 1].map((star, i) => {
              const count = distribution[i];
              const pct = allReviews.length > 0 ? Math.round((count / allReviews.length) * 100) : 0;
              return (
                <button
                  key={star}
                  type="button"
                  onClick={() => handleFilter(filter === star ? 'all' : (star as ReviewFilter))}
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-1.5 py-0.5 text-xs transition-colors hover:bg-primary-soft/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    filter === star ? 'bg-primary-soft font-semibold text-primary' : 'text-text-muted'
                  }`}
                  aria-pressed={filter === star}
                >
                  <span className="w-6 shrink-0 text-left">{star}★</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-rose-100">
                    <span className="block h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-400" style={{ width: `${pct}%` }} />
                  </span>
                  <span className="w-6 shrink-0 text-right tabular-nums">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5 border-t border-border pt-3">
            {filterChips.map((chip) => (
              <button
                key={String(chip.key)}
                type="button"
                onClick={() => handleFilter(chip.key)}
                className={`min-h-8 cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  filter === chip.key
                    ? 'bg-primary text-white'
                    : 'bg-surface text-text-muted ring-1 ring-border hover:text-primary'
                }`}
                aria-pressed={filter === chip.key}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {/* Cột phải: form + danh sách */}
        <div className="mt-4 min-w-0 md:mt-0">
          {isAuthenticated && !myReview && (
            <form onSubmit={handleSubmit} className="mb-5 rounded-2xl border border-border bg-surface-muted/30 p-4">
              <p className="text-sm font-bold text-text">{t('shareYourThoughts')}</p>
              <div className="mt-2.5 flex items-center gap-2">
                <span className="text-xs font-medium text-text-muted">{t('ratingLabel')}</span>
                <StarRating value={rating} onChange={setRating} />
                <span className="text-xs font-semibold text-primary">{rating}/5</span>
              </div>

              <textarea
                rows={3}
                maxLength={1000}
                placeholder={t('reviewPlaceholder')}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className="mt-2.5 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-ring"
              />

              <div className="mt-2">
                <label className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-xs font-medium text-primary hover:text-primary-hover focus-within:ring-2 focus-within:ring-ring rounded-lg">
                  <FiImage size={14} aria-hidden="true" />
                  <span>{t('addImages', { count: imageFiles.length })}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="sr-only"
                    onChange={handleImageChange}
                    disabled={submitting || uploadingImages}
                  />
                </label>
                {imagePreviews.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {imagePreviews.map((src, i) => (
                      <div key={i} className="relative h-16 w-16">
                        <img src={src} alt={`${t('images')} ${i + 1}`} className="h-full w-full rounded-lg object-cover ring-1 ring-border" />
                        <button
                          type="button"
                          onClick={() => removeImage(i)}
                          disabled={submitting || uploadingImages}
                          className="absolute -right-1 -top-1 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-primary text-[11px] font-bold text-white disabled:opacity-50"
                          aria-label={t('deleteImage')}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-text-subtle">{t('reviewSubmitHint')}</p>
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-gradient-to-r from-rose-600 to-amber-500 px-5 text-sm font-bold text-white shadow-sm transition hover:brightness-105 disabled:cursor-not-allowed disabled:from-stone-200 disabled:to-stone-200 disabled:text-stone-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {submitting
                    ? t('sendingReview')
                    : uploadingImages
                      ? t('uploadingImages')
                      : t('submitReview')}
                </button>
              </div>
            </form>
          )}

          {!isAuthenticated && (
            <p className="mb-4 rounded-xl border border-border bg-surface-muted/30 px-3.5 py-2.5 text-xs text-text-muted">
              <Link to="/login" className="font-semibold text-primary hover:underline">{t('common:loggedInAs')}</Link> {t('loginToReview')}
            </p>
          )}

          {myReview && (
            <p className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
              {t('youBadge')} · {t('reviewCount', { count: 1 })}
            </p>
          )}

          {loading ? (
            <div className="py-8 text-center text-sm text-text-muted">{t('loadingReviews')}</div>
          ) : visibleReviews.length === 0 ? (
            <p className="py-8 text-center text-sm text-text-muted">{t('noReviewsYet')}</p>
          ) : (
            <div className="space-y-3">
              {visibleReviews.map((review) => {
                const isOwn = review.userFullName === `${user?.firstName} ${user?.lastName}`.trim();
                const isAdmin = user?.role === 'Admin';
                const helpful = helpfulIds.has(review.id);
                return (
                  <article key={review.id} className="rounded-2xl border border-border bg-surface p-3.5">
                    <div className="flex items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary">
                        {review.userFullName.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-text">{review.userFullName}</span>
                            {isOwn && (
                              <span className="rounded bg-primary-soft px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                                {t('youBadge')}
                              </span>
                            )}
                            <StarRating value={review.rating} />
                          </div>
                          <span className="text-[11px] text-text-subtle">{formatDate(review.createdAt)}</span>
                        </div>
                        <p className="mt-1.5 text-sm leading-relaxed text-text-muted">{review.comment}</p>
                        {review.imageUrls?.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {review.imageUrls.map((url, i) => (
                              <a key={i} href={url} target="_blank" rel="noreferrer" className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg">
                                <img src={url} alt={`${t('images')} ${i + 1}`} className="h-16 w-16 rounded-lg object-cover ring-1 ring-border hover:opacity-90" />
                              </a>
                            ))}
                          </div>
                        )}
                        <div className="mt-2.5 flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => toggleHelpful(review.id)}
                            aria-pressed={helpful}
                            className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                              helpful ? 'bg-primary-soft text-primary' : 'text-text-subtle hover:bg-surface-muted hover:text-text'
                            }`}
                          >
                            <FiThumbsUp size={12} aria-hidden="true" />
                            {t('reviewHelpful')}
                          </button>
                          {(isOwn || isAdmin) && (
                            <button
                              type="button"
                              onClick={() => handleDelete(review.id)}
                              disabled={deletingId === review.id}
                              className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-text-subtle hover:text-primary disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <FiTrash2 size={12} aria-hidden="true" />
                              {t('deleteReview')}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
        </div>
      </div>
    </section>
  );
}
