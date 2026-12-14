import api from './api';
import type { ApiResponse, AuthResponse } from '../types/auth';

export const authService = {
  login: async (email: string, password: string): Promise<AuthResponse> => {
    const { data } = await api.post<ApiResponse<AuthResponse>>('/auth/login', {
      email,
      password,
    });
    return data.data;
  },

  /** Xóa refresh cookie phía server. */
  revoke: async (): Promise<void> => {
    await api.post('/auth/revoke', {});
  },
};
