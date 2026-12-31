import { useCallback, useState } from 'react';
import AdminConfirmDialog from './AdminConfirmDialog';

interface AdminConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'info';
  onConfirm: () => void | Promise<void>;
}

interface ConfirmState {
  open: boolean;
  loading: boolean;
  options: AdminConfirmOptions | null;
}

export default function useAdminConfirm() {
  const [state, setState] = useState<ConfirmState>({
    open: false,
    loading: false,
    options: null,
  });

  const confirm = useCallback((options: AdminConfirmOptions) => {
    setState({ open: true, loading: false, options });
  }, []);

  const close = useCallback(() => {
    setState({ open: false, loading: false, options: null });
  }, []);

  const handleConfirm = useCallback(async () => {
    if (!state.options) return;
    setState((prev) => ({ ...prev, loading: true }));
    try {
      await state.options.onConfirm();
      setState({ open: false, loading: false, options: null });
    } catch {
      setState((prev) => ({ ...prev, loading: false }));
    }
  }, [state.options]);

  const confirmDialog = state.options ? (
    <AdminConfirmDialog
      open={state.open}
      title={state.options.title}
      message={state.options.message}
      confirmLabel={state.options.confirmLabel}
      cancelLabel={state.options.cancelLabel}
      variant={state.options.variant}
      loading={state.loading}
      onConfirm={handleConfirm}
      onCancel={close}
    />
  ) : null;

  return { confirm, confirmDialog };
}
