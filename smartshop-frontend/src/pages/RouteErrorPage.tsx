import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

/**
 * Trang lỗi cấp route: bắt exception khi render hoặc lỗi từ loader/action,
 * thay vì để React Router hiện màn hình mặc định hoặc trắng trang.
 */
export default function RouteErrorPage() {
  const error = useRouteError();
  const { t } = useTranslation('common');

  const detail = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : null;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-50 px-4 text-center">
      <span className="text-5xl" aria-hidden>⚠️</span>
      <h1 className="text-xl font-bold text-gray-900">{t('errorTitle')}</h1>
      <p className="max-w-md text-sm text-gray-500">{t('errorDesc')}</p>
      {detail && (
        <code className="max-w-full overflow-x-auto rounded bg-gray-100 px-3 py-1.5 text-xs text-gray-500">
          {detail}
        </code>
      )}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
        >
          {t('reload')}
        </button>
        <a
          href="/"
          className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100"
        >
          {t('backHome')}
        </a>
      </div>
    </div>
  );
}
