import api from './api';
import type { DriverNotificationListDto } from '../types/delivery';

// Delivery API trả plain JSON (không bọc ApiResponse).
export const notificationService = {
  getAll: async (): Promise<DriverNotificationListDto> => {
    const { data } = await api.get<DriverNotificationListDto>('/deliveries/notifications');
    return data;
  },

  markRead: async (id: string): Promise<void> => {
    await api.post(`/deliveries/notifications/${id}/read`);
  },

  markAllRead: async (): Promise<number> => {
    const { data } = await api.post<number>('/deliveries/notifications/read-all');
    return data;
  },
};
