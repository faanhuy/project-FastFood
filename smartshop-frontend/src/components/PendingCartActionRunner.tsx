import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { useAuthStore } from '../store/authStore';
import { cartService } from '../services/cartService';
import { getApiError } from '../utils/errorHandler';
import { takePendingCartAction } from '../utils/pendingCartAction';

/**
 * Sau khi đăng nhập, hoàn tất hành động "thêm vào giỏ" khách đã bấm trước đó.
 * Việc điều hướng do LoginPage/RegisterPage đảm nhận (đích đã được useAuthGate
 * đặt thành /cart hoặc /checkout) để tránh hai nơi cùng navigate.
 */
export default function PendingCartActionRunner() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const refreshCartCount = useAuthStore((s) => s.refreshCartCount);
  const { t } = useTranslation('toast');

  useEffect(() => {
    if (!isAuthenticated) return;
    const action = takePendingCartAction();
    if (!action) return;

    const run = async () => {
      try {
        if (action.type === 'product') {
          await cartService.addToCart(action.productId, action.quantity, action.sizeId);
        } else {
          await cartService.addComboToCart(action.comboId, action.quantity);
        }
        refreshCartCount();
        toast.success(t('addToCartSuccess'));
      } catch (err) {
        toast.error(getApiError(err, t('addToCartFailed')));
      }
    };
    run();
  }, [isAuthenticated, refreshCartCount, t]);

  return null;
}
