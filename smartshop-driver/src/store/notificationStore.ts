import { create } from 'zustand';
import { notificationService } from '../services/notificationService';
import type { DriverNotificationDto } from '../types/delivery';

interface NotificationState {
  items: DriverNotificationDto[];
  unreadCount: number;
  loading: boolean;
  error: boolean;
  fetchNotifications: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  items: [],
  unreadCount: 0,
  loading: false,
  error: false,

  // Không toast ở đây: polling gọi hàm này mỗi 30s, lỗi mạng thoáng qua không nên spam.
  fetchNotifications: async () => {
    set({ loading: true, error: false });
    try {
      const data = await notificationService.getAll();
      set({ items: data.items, unreadCount: data.unreadCount, loading: false });
    } catch {
      set({ loading: false, error: true });
    }
  },

  markRead: async (id) => {
    const target = get().items.find((item) => item.id === id);
    if (!target || target.isRead) return;

    await notificationService.markRead(id);
    set((state) => ({
      items: state.items.map((item) =>
        item.id === id ? { ...item, isRead: true, readAt: new Date().toISOString() } : item
      ),
      unreadCount: Math.max(0, state.unreadCount - 1),
    }));
  },

  markAllRead: async () => {
    if (get().unreadCount === 0) return;

    await notificationService.markAllRead();
    set((state) => ({
      items: state.items.map((item) =>
        item.isRead ? item : { ...item, isRead: true, readAt: new Date().toISOString() }
      ),
      unreadCount: 0,
    }));
  },
}));
