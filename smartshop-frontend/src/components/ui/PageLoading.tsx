import { LoadingDots } from './LoadingDots';

interface PageLoadingProps {
  /** Chữ dưới chấm loading; đã dịch sẵn từ caller. */
  label?: string;
  /** Chiếm cả màn hình (dùng cho Suspense fallback khi chuyển route). */
  fullScreen?: boolean;
  /** Kiểu hộp trắng nổi (dùng trong trang đã có nền) thay vì chỉ chấm trần. */
  variant?: 'plain' | 'card';
}

/** Trạng thái đang tải dùng chung: 3 chấm + nhãn, không chiếm layout bằng skeleton. */
export function PageLoading({ label, fullScreen = false, variant = 'plain' }: PageLoadingProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center gap-3 ${
        fullScreen ? 'min-h-screen' : 'min-h-[45vh]'
      }`}
    >
      <div
        className={
          variant === 'card'
            ? 'flex flex-col items-center gap-3 rounded-2xl bg-white px-10 py-7 shadow-sm ring-1 ring-gray-100'
            : 'flex flex-col items-center gap-3'
        }
      >
        <LoadingDots />
        {label && <p className="text-sm text-gray-400">{label}</p>}
      </div>
    </div>
  );
}
