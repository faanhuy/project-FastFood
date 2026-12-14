import { create } from 'zustand';
import type { AuthResponse } from '../types/auth';

// Bản cũ lưu token vào localStorage; xóa để không còn token tồn đọng trên máy.
const LEGACY_AUTH_KEY = 'smartshop-driver-auth';
try {
  localStorage.removeItem(LEGACY_AUTH_KEY);
} catch {
  // localStorage có thể bị chặn (chế độ riêng tư) - bỏ qua
}

export type AuthStatus = 'loading' | 'authenticated' | 'guest';

export interface AuthUser {
  email: string;
  firstName: string;
  lastName: string;
  role: string;
}

interface AuthState {
  accessToken: string | null;
  user: AuthUser | null;
  status: AuthStatus;
  setAuth: (data: AuthResponse) => void;
  setAccessToken: (accessToken: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()((set) => ({
  accessToken: null,
  user: null,
  status: 'loading',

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
    });
  },

  setAccessToken: (accessToken: string) => set({ accessToken }),

  logout: () =>
    set({
      accessToken: null,
      user: null,
      status: 'guest',
    }),
}));

export const isCourier = (user: AuthUser | null): boolean =>
  user?.role?.toLowerCase() === 'courier';
