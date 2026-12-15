import { create } from 'zustand';
import type { AuthResponse } from '../types/auth';

interface AuthUser {
  email: string;
  firstName: string;
  lastName: string;
  role: string;
}

export type AuthStatus = 'loading' | 'authenticated' | 'guest';

interface AuthState {
  accessToken: string | null;
  user: AuthUser | null;
  status: AuthStatus;
  /** Giữ lại cho các component cũ; luôn đồng bộ với status === 'authenticated'. */
  isAuthenticated: boolean;
  cartVersion: number;
  wishlistVersion: number;
  setAuth: (data: AuthResponse) => void;
  setAccessToken: (accessToken: string | null) => void;
  updateUser: (patch: Partial<AuthUser>) => void;
  logout: () => void;
  refreshCartCount: () => void;
  refreshWishlistCount: () => void;
}

// Bản cũ lưu token/user trong localStorage. Xoá ngay khi module khởi tạo để không
// còn phiên "đăng nhập giả" sau khi chuyển sang refresh token HttpOnly cookie.
const LEGACY_AUTH_STORAGE_KEY = 'smartshop-auth';
try {
  localStorage.removeItem(LEGACY_AUTH_STORAGE_KEY);
} catch {
  // localStorage có thể bị chặn (chế độ riêng tư) — bỏ qua.
}

export const useAuthStore = create<AuthState>()((set) => ({
  accessToken: null,
  user: null,
  status: 'loading',
  isAuthenticated: false,
  cartVersion: 0,
  wishlistVersion: 0,

  setAuth: (data: AuthResponse) => {
    set({
      accessToken: data.token,
      user: {
        email: data.email,
        firstName: data.firstName,
        lastName: data.lastName,
        role: data.role,
      },
      status: 'authenticated',
      isAuthenticated: true,
    });
  },

  setAccessToken: (accessToken: string | null) =>
    set(
      accessToken
        ? { accessToken, status: 'authenticated', isAuthenticated: true }
        : { accessToken: null, status: 'guest', isAuthenticated: false }
    ),

  updateUser: (patch: Partial<AuthUser>) =>
    set((s) => ({ user: s.user ? { ...s.user, ...patch } : s.user })),

  logout: () =>
    set({
      accessToken: null,
      user: null,
      status: 'guest',
      isAuthenticated: false,
      cartVersion: 0,
      wishlistVersion: 0,
    }),

  refreshCartCount: () =>
    set((s) => ({ cartVersion: s.cartVersion + 1 })),

  refreshWishlistCount: () =>
    set((s) => ({ wishlistVersion: s.wishlistVersion + 1 })),
}));
