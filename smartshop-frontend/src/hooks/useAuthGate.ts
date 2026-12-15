import { useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { savePendingCartAction, type PendingCartAction } from '../utils/pendingCartAction';

/**
 * Chặn hành động cần đăng nhập mà không làm mất ý định của khách:
 * lưu action (nếu có) rồi chuyển tới /login kèm `from` để quay lại đúng trang.
 * Trả về true nếu đã đăng nhập và caller được phép chạy tiếp.
 */
export function useAuthGate() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const navigate = useNavigate();
  const location = useLocation();

  return (pending?: PendingCartAction): boolean => {
    if (isAuthenticated) return true;
    if (pending) savePendingCartAction(pending);
    // Nếu hành động chờ có đích riêng (/cart, /checkout) thì login xong đi thẳng tới đó;
    // LoginPage là nơi duy nhất điều hướng nên không bị ghi đè.
    navigate('/login', {
      state: { from: pending?.redirectTo ?? location.pathname + location.search },
    });
    return false;
  };
}
