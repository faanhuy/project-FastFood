import { FiAlertTriangle, FiInfo, FiX } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';

interface AdminConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'info';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const VARIANT_CONFIG = {
  danger: {
    icon: FiAlertTriangle,
    iconClass: 'bg-rose-50 text-rose-600',
    buttonClass: 'bg-rose-600 hover:bg-rose-700 text-white',
  },
  warning: {
    icon: FiAlertTriangle,
    iconClass: 'bg-amber-50 text-amber-600',
    buttonClass: 'bg-amber-600 hover:bg-amber-700 text-white',
  },
  info: {
    icon: FiInfo,
    iconClass: 'bg-sky-50 text-sky-600',
    buttonClass: 'bg-sky-600 hover:bg-sky-700 text-white',
  },
};

export default function AdminConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  variant = 'warning',
  loading = false,
  onConfirm,
  onCancel,
}: AdminConfirmDialogProps) {
  const { t } = useTranslation('common');

  if (!open) return null;

  const config = VARIANT_CONFIG[variant];
  const Icon = config.icon;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
        onClick={() => !loading && onCancel()}
      />
      <div
        className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
        role="alertdialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${config.iconClass}`}>
              <Icon size={20} aria-hidden />
            </span>
            <h2 className="text-lg font-bold text-gray-900">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            aria-label={t('close')}
            className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 disabled:opacity-50"
          >
            <FiX size={18} />
          </button>
        </div>

        <div className="px-5 py-4">
          <p className="text-sm leading-relaxed text-gray-600">{message}</p>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-gray-200 bg-gray-50 px-5 py-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="inline-flex h-10 items-center rounded-xl border border-gray-300 bg-white px-4 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-50"
          >
            {cancelLabel ?? t('cancel')}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`inline-flex h-10 items-center rounded-xl px-4 text-sm font-semibold transition-colors disabled:opacity-60 ${config.buttonClass}`}
          >
            {loading ? t('processing') : confirmLabel ?? t('confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}
