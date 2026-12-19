import { create } from 'zustand';

interface LoyaltyWidgetState {
  visible: boolean;
  setVisible: (visible: boolean) => void;
  toggle: () => void;
}

/**
 * Trạng thái ẩn/hiện nút nổi Điểm danh & Vòng quay.
 * Cố ý KHÔNG lưu vào localStorage: ẩn chỉ có hiệu lực trong phiên hiện tại,
 * tải lại web là nút hiện lại.
 */
export const useLoyaltyWidgetStore = create<LoyaltyWidgetState>()((set) => ({
  visible: true,
  setVisible: (visible) => set({ visible }),
  toggle: () => set((state) => ({ visible: !state.visible })),
}));
