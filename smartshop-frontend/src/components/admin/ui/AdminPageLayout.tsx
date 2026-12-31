import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FiRefreshCw } from 'react-icons/fi';
import AdminLayout from '../../AdminLayout';
import { useAdminRefreshStore } from '../../../store/useAdminRefreshStore';

interface AdminPageLayoutProps {
  title: string;
  /** Dòng phụ dưới tiêu đề trang. */
  subtitle?: string;
  /** Cụm nút hành động chính bên phải tiêu đề (Import CSV, + Thêm mới...). */
  actions?: ReactNode;
  /** Cụm hành động hiển thị ở hàng 2 trên mobile. Mặc định dùng lại actions. */
  mobileActions?: ReactNode;
  /** Callback làm mới tùy chỉnh. Mặc định dùng remount route của AdminLayout. */
  onRefresh?: () => void;
  hideRefresh?: boolean;
  children: ReactNode;
}

export default function AdminPageLayout({
  title,
  subtitle,
  actions,
  mobileActions,
  onRefresh,
  hideRefresh = false,
  children,
}: AdminPageLayoutProps) {
  const { t } = useTranslation('admin');
  const triggerRefresh = useAdminRefreshStore((s) => s.triggerRefresh);

  const handleRefresh = () => {
    if (onRefresh) onRefresh();
    else triggerRefresh();
  };

  const headerActions = (
    <div className="flex flex-wrap items-center gap-2">
      {actions}
      {!hideRefresh && (
        <button
          type="button"
          onClick={handleRefresh}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
        >
          <FiRefreshCw size={14} aria-hidden />
          {t('refresh')}
        </button>
      )}
    </div>
  );

  const mobileActionsNode = mobileActions ?? actions;
  const mobileHeaderActions = mobileActionsNode ? (
    <div className="flex w-full flex-wrap items-center gap-2">{mobileActionsNode}</div>
  ) : undefined;

  const mobileRefresh = !hideRefresh ? (
    <button
      type="button"
      onClick={handleRefresh}
      title={t('refresh')}
      aria-label={t('refresh')}
      className="flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-white text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 active:scale-[0.98]"
    >
      <FiRefreshCw size={16} aria-hidden />
    </button>
  ) : undefined;

  return (
    <AdminLayout
      title={title}
      subtitle={subtitle}
      headerActions={headerActions}
      mobileHeaderActions={mobileHeaderActions}
      mobileRefresh={mobileRefresh}
    >
      {children}
    </AdminLayout>
  );
}
