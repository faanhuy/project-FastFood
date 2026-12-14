import { create } from 'zustand';

/**
 * Số đếm hiển thị trên badge (giỏ hàng, đơn hàng).
 * Navbar là nơi fetch dữ liệu; MobileTabBar đọc lại để không gọi API trùng.
 */
interface BadgeCountsState {
  cartCount: number;
  orderCount: number;
  setCartCount: (count: number) => void;
  setOrderCount: (count: number) => void;
  reset: () => void;
}

export const useBadgeCountsStore = create<BadgeCountsState>((set) => ({
  cartCount: 0,
  orderCount: 0,
  setCartCount: (cartCount) => set({ cartCount }),
  setOrderCount: (orderCount) => set({ orderCount }),
  reset: () => set({ cartCount: 0, orderCount: 0 }),
}));
