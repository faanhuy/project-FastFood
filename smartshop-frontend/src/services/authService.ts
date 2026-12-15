import api from './api';
import { useAuthStore } from '../store/authStore';
import type {
  ApiResponse,
  AuthResponse,
  LoginRequest,
  RegisterPendingResponse,
  RegisterRequest,
} from '../types/auth';

export const authService = {
  login: async (data: LoginRequest): Promise<AuthResponse> => {
    const { data: res } = await api.post<ApiResponse<AuthResponse>>('/auth/login', data);
    return res.data;
  },

  register: async (data: RegisterRequest): Promise<RegisterPendingResponse> => {
    const { data: res } = await api.post<ApiResponse<RegisterPendingResponse>>('/auth/register', data);
    return res.data;
  },

  verifyEmail: async (email: string, code: string): Promise<AuthResponse> => {
    const { data: res } = await api.post<ApiResponse<AuthResponse>>('/auth/verify-email', { email, code });
    return res.data;
  },

  resendVerification: async (email: string): Promise<void> => {
    await api.post<ApiResponse<null>>('/auth/resend-verification', { email });
  },

  refresh: async (): Promise<AuthResponse> => {
    const { data: res } = await api.post<ApiResponse<AuthResponse>>('/auth/refresh', {});
    return res.data;
  },

  revoke: async (accessToken?: string | null): Promise<void> => {
    await api.post<ApiResponse<null>>('/auth/revoke', {}, {
      // Truyền token tường minh: logoutUser xoá store ngay nên interceptor có thể
      // không còn đọc được token lúc request thực sự chạy.
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    });
  },

  changePassword: async (currentPassword: string, newPassword: string): Promise<void> => {
    await api.post('/auth/change-password', { currentPassword, newPassword });
  },

  forgotPassword: async (email: string): Promise<void> => {
    await api.post('/auth/forgot-password', { email });
  },

  googleLogin: async (idToken: string): Promise<AuthResponse> => {
    const { data: res } = await api.post<ApiResponse<AuthResponse>>('/auth/google', { idToken });
    return res.data;
  },
};

/**
 * Đăng xuất một chỗ cho mọi call site: thu hồi refresh cookie ở backend (best effort)
 * rồi xoá phiên local. Không chờ network để UI chuyển sang guest ngay.
 */
export const logoutUser = (): void => {
  const accessToken = useAuthStore.getState().accessToken;
  void authService.revoke(accessToken).catch(() => undefined);
  useAuthStore.getState().logout();
};
