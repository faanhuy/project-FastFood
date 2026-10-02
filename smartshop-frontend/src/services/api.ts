import axios from 'axios';
import { useAuthStore } from '../store/authStore';
import type { ApiResponse, AuthResponse } from '../types/auth';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'https://localhost:7046/api';

const api = axios.create({
  baseURL: API_BASE_URL,
});

// Giải mã exp (ms) từ access token JWT mà không cần thư viện ngoài.
// Trả về null nếu token không hợp lệ/không có exp.
export const getAccessTokenExpMs = (token: string | null): number | null => {
  if (!token) return null;
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '==='.slice((b64.length + 3) % 4);
    const payload = JSON.parse(atob(padded));
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
};

// Attach access token and Accept-Language header to every request
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  // Set Accept-Language header from localStorage or default to 'vi'
  try {
    const stored = localStorage.getItem('smartshop_language');
    const parsed = stored ? JSON.parse(stored) : null;
    const lang = parsed?.state?.language ?? 'vi';
    config.headers['Accept-Language'] = lang;
  } catch {
    config.headers['Accept-Language'] = 'vi';
  }

  return config;
});

// Một promise refresh dùng chung cho mọi nơi (interceptor 401 + proactive refresh
// lúc mở app) để không gọi /auth/refresh song song — refresh token xoay vòng, gọi
// trùng sẽ làm một trong hai lần thất bại và văng đăng nhập oan.
let refreshPromise: Promise<string> | null = null;

export const refreshAccessToken = (): Promise<string> => {
  if (refreshPromise) return refreshPromise;

  const { refreshToken, setTokens, logout } = useAuthStore.getState();
  if (!refreshToken) {
    logout();
    return Promise.reject(new Error('no_refresh_token'));
  }

  refreshPromise = axios
    .post<ApiResponse<AuthResponse>>(`${API_BASE_URL}/auth/refresh`, { refreshToken })
    .then(({ data }) => {
      const { token, refreshToken: newRefreshToken } = data.data;
      setTokens(token, newRefreshToken);
      return token;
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

// Auto-refresh on 401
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
