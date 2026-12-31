import { create } from 'zustand';

interface MobileUiState {
  searchOpen: boolean;
  accountSheetOpen: boolean;
  /**
   * true khi người dùng cuộn xuống: Header và thanh tìm kiếm/lọc (trang /products)
   * dùng chung cờ này để cùng trượt ẩn / hiện lại đồng nhịp.
   */
  scrollHidden: boolean;
  /** Số nơi đang giữ thanh sticky không cho tự ẩn (dropdown bộ lọc, modal, ô tìm kiếm đang focus...). */
  scrollLocks: number;
  /** Chiều cao thực tế của Header, dùng làm `top` cho thanh tìm kiếm/lọc. */
  headerHeight: number;
  openSearch: () => void;
  closeSearch: () => void;
  openAccountSheet: () => void;
  closeAccountSheet: () => void;
  setScrollHidden: (hidden: boolean) => void;
  lockScrollHide: () => void;
  unlockScrollHide: () => void;
  setHeaderHeight: (height: number) => void;
}

export const useMobileUiStore = create<MobileUiState>((set) => ({
  searchOpen: false,
  accountSheetOpen: false,
  scrollHidden: false,
  scrollLocks: 0,
  headerHeight: 0,
  openSearch: () => set({ searchOpen: true, accountSheetOpen: false }),
  closeSearch: () => set({ searchOpen: false }),
  openAccountSheet: () => set({ accountSheetOpen: true, searchOpen: false }),
  closeAccountSheet: () => set({ accountSheetOpen: false }),
  setScrollHidden: (hidden: boolean) => set({ scrollHidden: hidden }),
  lockScrollHide: () => set((s) => ({ scrollLocks: s.scrollLocks + 1 })),
  unlockScrollHide: () => set((s) => ({ scrollLocks: Math.max(0, s.scrollLocks - 1) })),
  setHeaderHeight: (height: number) => set({ headerHeight: height }),
}));
