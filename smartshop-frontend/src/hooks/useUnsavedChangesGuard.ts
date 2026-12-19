import { useState } from 'react';
import { useTranslation } from 'react-i18next';

type ConfirmFn = (options: {
  title: string;
  message: string;
  variant?: 'danger' | 'warning' | 'info';
  confirmLabel?: string;
  cancelLabel?: string;
}) => Promise<boolean>;

/**
 * Chặn đóng form khi đang có thay đổi chưa lưu: hỏi xác nhận thay vì âm thầm mất dữ liệu.
 * Dùng chung cho các modal CRUD admin.
 */
export function useUnsavedChangesGuard(confirm: ConfirmFn) {
  const { t } = useTranslation('admin');
  const [dirty, setDirty] = useState(false);

  const markDirty = () => setDirty(true);
  const resetDirty = () => setDirty(false);

  const guardClose = async (close: () => void) => {
    if (!dirty) {
      close();
      return;
    }

    const ok = await confirm({
      title: t('discardChangesTitle'),
      message: t('discardChangesMessage'),
      variant: 'warning',
      confirmLabel: t('discardChangesConfirm'),
      cancelLabel: t('keepEditing'),
    });

    if (ok) close();
  };

  return { dirty, markDirty, resetDirty, guardClose };
}
