import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

function ErrorFallback({ onReload, onHome }: { onReload: () => void; onHome: () => void }) {
  const { t } = useTranslation('common');
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-50 px-4 text-center">
      <span className="text-5xl" aria-hidden>⚠️</span>
      <h1 className="text-xl font-bold text-gray-900">{t('errorTitle')}</h1>
      <p className="max-w-md text-sm text-gray-500">{t('errorDesc')}</p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onReload}
          className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
        >
          {t('reload')}
        </button>
        <button
          type="button"
          onClick={onHome}
          className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100"
        >
          {t('backHome')}
        </button>
      </div>
    </div>
  );
}

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Lưới an toàn cuối cùng: một lỗi render không được làm cả app trắng trang.
 * Class component vì React chỉ hỗ trợ error boundary qua lifecycle class.
 */
export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled UI error', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <ErrorFallback
          onReload={() => window.location.reload()}
          onHome={() => window.location.assign('/')}
        />
      );
    }
    return this.props.children;
  }
}
