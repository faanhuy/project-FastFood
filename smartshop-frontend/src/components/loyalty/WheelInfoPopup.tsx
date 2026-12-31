import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { FiInfo, FiX } from 'react-icons/fi';

interface WheelInfoPopupProps {
  open: boolean;
  title: string;
  subtitle?: string;
  imageUrl?: string | null;
  onClose: () => void;
}

/** Popup "Thể lệ": xem ảnh chương trình khổ lớn + mô tả chi tiết mà không ảnh hưởng bố cục vòng quay. */
export function WheelInfoPopup({ open, title, subtitle, imageUrl, onClose }: WheelInfoPopupProps) {
  const { t } = useTranslation('loyalty');
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = !!imageUrl && failedUrl !== imageUrl;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <button
        type="button"
        aria-label={t('widgetClose', { defaultValue: 'Đóng' })}
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-stone-950/45 backdrop-blur-[2px]"
      />

      <div className="relative max-h-[88vh] w-full max-w-md overflow-y-auto rounded-3xl border-2 border-white bg-surface p-4 shadow-2xl shadow-rose-900/25">
        <div className="flex items-start justify-between gap-3">
          <h3 className="flex items-center gap-2 text-base font-bold text-text">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-amber-400 text-white">
              <FiInfo size={15} aria-hidden="true" />
            </span>
            <span className="min-w-0 truncate">{t('spinInfoTitle', { defaultValue: 'Thể lệ' })}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('widgetClose', { defaultValue: 'Đóng' })}
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-text-subtle ring-1 ring-stone-200 transition hover:bg-stone-50 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <FiX size={16} aria-hidden="true" />
          </button>
        </div>

        {showImage ? (
          <div className="mt-3 overflow-hidden rounded-xl bg-white">
            <img
              src={imageUrl ?? ''}
              alt={title}
              onError={() => setFailedUrl(imageUrl ?? null)}
              className="h-auto w-full rounded-xl object-contain"
            />
          </div>
        ) : (
          <div className="mt-3 flex h-28 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-100 via-amber-50 to-rose-50 text-rose-300">
            <FiInfo size={28} aria-hidden="true" />
          </div>
        )}

        <p className="mt-3 text-sm font-bold text-text">{title}</p>
        {subtitle && <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-text-muted">{subtitle}</p>}

        <button
          type="button"
          onClick={onClose}
          className="mt-4 inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-2xl bg-gradient-to-r from-rose-600 via-rose-500 to-amber-500 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-rose-900/15 transition hover:brightness-105 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
        >
          {t('widgetClose', { defaultValue: 'Đóng' })}
        </button>
      </div>
    </div>,
    document.body
  );
}
