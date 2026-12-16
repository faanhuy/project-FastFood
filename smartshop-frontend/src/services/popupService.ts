import api from './api';
import type { ApiResponse } from '../types/auth';
import type { PopupBannerDto, PopupBannerRequest } from '../types/popup';

export const popupService = {
  getActive: async (): Promise<PopupBannerDto[]> => {
    const { data } = await api.get<ApiResponse<PopupBannerDto[]>>('/popup-banners/active');
    return data.data ?? [];
  },

  getAll: async (): Promise<PopupBannerDto[]> => {
    const { data } = await api.get<ApiResponse<PopupBannerDto[]>>('/admin/popup-banners');
    return data.data ?? [];
  },

  create: async (req: PopupBannerRequest): Promise<PopupBannerDto> => {
    const { data } = await api.post<ApiResponse<PopupBannerDto>>('/admin/popup-banners', req);
    return data.data!;
  },

  update: async (id: string, req: PopupBannerRequest): Promise<PopupBannerDto> => {
    const { data } = await api.put<ApiResponse<PopupBannerDto>>(`/admin/popup-banners/${id}`, req);
    return data.data!;
  },

  toggle: async (id: string): Promise<PopupBannerDto> => {
    const { data } = await api.patch<ApiResponse<PopupBannerDto>>(`/admin/popup-banners/${id}/toggle`);
    return data.data!;
  },

  remove: async (id: string): Promise<void> => {
    await api.delete(`/admin/popup-banners/${id}`);
  },
};
