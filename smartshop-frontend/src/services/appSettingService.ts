import api from './api';
import type { ApiResponse } from '../types/auth';
import type { AppSettingDto, UpsertAppSettingRequest } from '../types/appSetting';

export const appSettingService = {
  getAll: async (): Promise<AppSettingDto[]> => {
    const { data } = await api.get<ApiResponse<AppSettingDto[]>>('/admin/app-settings');
    return data.data ?? [];
  },

  upsert: async (payload: UpsertAppSettingRequest): Promise<AppSettingDto> => {
    const { data } = await api.put<ApiResponse<AppSettingDto>>('/admin/app-settings', payload);
    return data.data!;
  },

  // Key có dấu ':' nên đi qua query string thay vì route param.
  remove: async (key: string): Promise<void> => {
    await api.delete('/admin/app-settings', { params: { key } });
  },
};
