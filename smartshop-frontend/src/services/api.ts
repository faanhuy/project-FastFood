import axios from 'axios';
import { useAuthStore } from '../store/authStore';
import type { ApiResponse, AuthResponse } from '../types/auth';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'https://localhost:7046/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  // Refresh token nằm trong HttpOnly cookie (Path=/api/auth) nên mọi call auth
  // phải gửi kèm cookie; JS không đọc được cookie này.
  withCredentials: true,
});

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

// Một promise refresh dùng chung cho mọi nơi (interceptor 401 + bootstrap lúc mở app)
// để không gọi /auth/refresh song song — refresh cookie xoay vòng, gọi trùng sẽ làm
// một trong hai lần thất bại và văng đăng nhập oan.
let refreshPromise: Promise<string> | null = null;

export const refreshAccessToken = (): Promise<string> => {
  if (refreshPromise) return refreshPromise;

  refreshPromise = axios
    // Dùng axios trần (không qua interceptor của api) để tránh vòng lặp refresh khi
    // chính /auth/refresh trả 401.
    .post<ApiResponse<AuthResponse>>(
      `${API_BASE_URL}/auth/refresh`,
      {},
      { withCredentials: true }
    )
    .then(({ data }) => {
      // setAuth thay vì chỉ set token: AuthResponse còn chứa user/role để AdminRoute
      // và header hoạt động đúng sau khi reload trang.
      useAuthStore.getState().setAuth(data.data);
      return data.data.token;
    })
    .catch((err) => {
      useAuthStore.getState().logout();
      throw err;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
};

/**
 * Khôi phục phiên lúc mở app: thử refresh bằng HttpOnly cookie. Nếu thất bại thì
 * chuyển hẳn sang guest thay vì hiển thị trạng thái "đã đăng nhập" giả.
 */
export const bootstrapAuth = async (): Promise<void> => {
  if (useAuthStore.getState().status !== 'loading') return;
  try {
    await refreshAccessToken();
  } catch {
    useAuthStore.getState().logout();
  }
};

// Auto-refresh on 401 (retry đúng một lần)
const NO_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/revoke',
  '/auth/verify-email',
  '/auth/resend-verification',
  '/auth/google',
];

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const url: string = original?.url ?? '';
    // Các call auth không được kích hoạt refresh: tránh vòng lặp và tránh việc
    // /auth/revoke (đang đăng xuất) lại refresh thành công rồi đăng nhập lại.
    const skipRefresh = NO_REFRESH_PATHS.some((path) => url.includes(path));

    if (error.response?.status !== 401 || !original || original._retry || skipRefresh) {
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
