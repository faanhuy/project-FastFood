import { useCallback, useEffect } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FiX } from 'react-icons/fi';
import useAdminConfirm from './useAdminConfirm';

interface AdminFormDrawerProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void | Promise<void>;
  title: string;
  subtitle?: string;
  children: ReactNode;
  saving?: boolean;
  submitLabel?: string;
  cancelLabel?: string;
  error?: string | null;
  isDirty?: boolean;
  widthClass?: string;
}

export default function AdminFormDrawer({
  open,
  onClose,
  onSubmit,
  title,
  subtitle,
  children,
  saving = false,
  submitLabel,
  cancelLabel,
  error,
  isDirty = false,
  widthClass = 'max-w-xl',
}: AdminFormDrawerProps) {
  const { t } = useTranslation(['common', 'admin']);
  const { confirm, confirmDialog } = useAdminConfirm();

  const requestClose = useCallback(() => {
    if (saving) return;
    if (isDirty) {
      confirm({
        title: t('confirmCloseTitle', { ns: 'admin' }),
        message: t('discardChangesConfirm', { ns: 'admin' }),
        variant: 'warning',
        confirmLabel: t('close'),
        onConfirm: onClose,
      });
      return;
    }
    onClose();
  }, [confirm, isDirty, onClose, saving, t]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
    };
    document.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [open, requestClose]);

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px]" />
      <aside
        className={`relative z-10 flex max-h-[90vh] w-full ${widthClass} flex-col overflow-hidden rounded-2xl bg-white shadow-2xl`}
        role="dialog"
        aria-modal="true"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-gray-200 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-gray-900">{title}</h2>
            {subtitle && <p className="mt-1 text-xs text-gray-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={requestClose}
            disabled={saving}
            aria-label={t('close')}
            className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 disabled:opacity-50"
          >
            <FiX size={20} />
          </button>
        </header>

        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {children}
          </div>

          {error && (
            <div className="mx-5 mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
              {error}
            </div>
          )}

          <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-gray-200 bg-gray-50 px-5 py-3">
            <button
              type="button"
              onClick={requestClose}
              disabled={saving}
              className="inline-flex h-10 items-center rounded-xl border border-gray-300 bg-white px-4 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-50"
            >
              {cancelLabel ?? t('cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-60"
            >
              {saving
                ? t('saving', { ns: 'admin' })
                : submitLabel ?? t('save')}
            </button>
          </footer>
        </form>
      </aside>
      </div>
      {confirmDialog}
    </>
  );
}
