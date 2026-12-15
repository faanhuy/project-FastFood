import { create } from 'zustand';

interface AdminRefreshState {
  refreshKey: number;
  triggerRefresh: () => void;
}

/**
 * Nút "Làm mới" ở AdminLayout tăng key này; root route dùng key để remount
 * trang admin hiện tại → useEffect tải dữ liệu chạy lại mà không F5 cả ứng dụng.
 * Phải remount ở cấp route vì state/effect nằm trong component trang, không phải
 * trong phần children mà AdminLayout nhận.
 */
export const useAdminRefreshStore = create<AdminRefreshState>((set) => ({
  refreshKey: 0,
  triggerRefresh: () => set((state) => ({ refreshKey: state.refreshKey + 1 })),
}));
