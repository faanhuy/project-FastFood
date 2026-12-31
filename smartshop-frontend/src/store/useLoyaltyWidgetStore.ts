import { create } from 'zustand';

interface LoyaltyWidgetState {
  visible: boolean;
  /** Popup đang mở: dùng để ẩn nút chat nổi, tránh đè nội dung sheet/modal. */
  dialogOpen: boolean;
  /** Tăng giá trị để yêu cầu mở popup (từ bottom sheet / FAB). */
  openRequest: number;
  setVisible: (visible: boolean) => void;
  setDialogOpen: (open: boolean) => void;
  requestOpen: () => void;
  toggle: () => void;
}

/**
 * Trạng thái ẩn/hiện nút nổi Điểm danh & Vòng quay.
 * Cố ý KHÔNG lưu vào localStorage: ẩn chỉ có hiệu lực trong phiên hiện tại,
 * tải lại web là nút hiện lại.
 */
export const useLoyaltyWidgetStore = create<LoyaltyWidgetState>()((set) => ({
  visible: true,
  dialogOpen: false,
  openRequest: 0,
  setVisible: (visible) => set((state) => ({ visible, dialogOpen: visible ? state.dialogOpen : false })),
  setDialogOpen: (dialogOpen) => set({ dialogOpen }),
  requestOpen: () => set((state) => ({ visible: true, openRequest: state.openRequest + 1 })),
  toggle: () => set((state) => ({ visible: !state.visible })),
}));
