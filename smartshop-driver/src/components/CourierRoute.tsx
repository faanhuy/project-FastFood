import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { isCourier, useAuthStore } from '../store/authStore';

/**
 * Chỉ cho user đã đăng nhập và có role Courier vào các trang tài xế.
 * Đang khôi phục phiên thì hiện loading; chưa đăng nhập hoặc sai role đều về /login.
 */
export default function CourierRoute({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { status, user } = useAuthStore();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div
        role="status"
        className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-surface-muted text-sm text-text-muted"
      >
        <span className="size-8 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
        {t('common:loading')}
      </div>
    );
  }

  if (status !== 'authenticated' || !isCourier(user)) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
}
