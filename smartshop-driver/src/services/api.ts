import axios from 'axios';
import { useAuthStore } from '../store/authStore';
import type { ApiResponse, AuthResponse } from '../types/auth';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8080/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  // Refresh token nằm trong HttpOnly cookie nên request phải gửi kèm cookie.
  withCredentials: true,
});

// Gắn access token vào mọi request
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Một promise refresh dùng chung: refresh token xoay vòng nên không được gọi song song.
let refreshPromise: Promise<string> | null = null;

/**
 * Gọi /auth/refresh bằng cookie HttpOnly. Thành công thì cập nhật lại phiên,
 * thất bại thì đăng xuất. JS không đọc được refresh cookie nên không truyền gì.
 */
export const refreshAccessToken = (): Promise<string> => {
  if (refreshPromise) return refreshPromise;

  const { setAuth, logout } = useAuthStore.getState();

  refreshPromise = axios
    .post<ApiResponse<AuthResponse>>(
      `${API_BASE_URL}/auth/refresh`,
      {},
      { withCredentials: true }
    )
    .then(({ data }) => {
      setAuth(data.data);
      return data.data.token;
    })
    .catch((err) => {
      logout();
      throw err;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
};

/**
 * Chạy một lần khi app khởi động: nếu đang ở trạng thái 'loading' thì thử khôi phục
 * phiên từ refresh cookie (giữ đăng nhập khi reload). Không có cookie hợp lệ → guest.
 */
export const bootstrapAuth = async (): Promise<void> => {
  if (useAuthStore.getState().status !== 'loading') return;
  try {
    await refreshAccessToken();
  } catch {
    // refreshAccessToken đã gọi logout() khi thất bại
  }
};

// 401 → refresh một lần rồi retry đúng request cũ
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;

    if (error.response?.status !== 401 || !original || original._retry) {
      return Promise.reject(error);
    }

    original._retry = true;

    try {
      const token = await refreshAccessToken();
      original.headers.Authorization = `Bearer ${token}`;
      return api(original);
    } catch (err) {
      return Promise.reject(err);
    }
  }
);

export default api;
