import api from '@/services/api';
import type { ApiResponse } from '@/types/auth';
import type {
  SupportConversation,
  SupportMessage,
  SupportSendResult,
} from '@/types/support';

const supportService = {
  startConversation: async (guestToken?: string, customerName?: string) => {
    const { data } = await api.post<ApiResponse<SupportConversation>>('/support/conversations', {
      guestToken,
      customerName,
    });
    return data.data!;
  },

  getMessages: async (conversationId: string, guestToken?: string) => {
    const { data } = await api.get<ApiResponse<SupportMessage[]>>(
      `/support/conversations/${conversationId}/messages`,
      { params: guestToken ? { guestToken } : undefined },
    );
    return data.data ?? [];
  },

  sendMessage: async (
    conversationId: string,
    content: string,
    guestToken?: string,
    customerName?: string,
  ) => {
    const { data } = await api.post<ApiResponse<SupportSendResult>>(
      `/support/conversations/${conversationId}/messages`,
      { content, customerName, guestToken },
    );
    return data.data!;
  },

  markRead: async (conversationId: string, guestToken?: string) => {
    const { data } = await api.post<ApiResponse<boolean>>(
      `/support/conversations/${conversationId}/read`,
      { guestToken },
    );
    return data.data;
  },

  admin: {
    getConversations: async (status?: string) => {
      const { data } = await api.get<ApiResponse<SupportConversation[]>>(
        '/admin/support/conversations',
        { params: status ? { status } : undefined },
      );
      return data.data ?? [];
    },
    getMessages: async (conversationId: string) => {
      const { data } = await api.get<ApiResponse<SupportMessage[]>>(
        `/admin/support/conversations/${conversationId}/messages`,
      );
      return data.data ?? [];
    },
    assign: async (conversationId: string) => {
      const { data } = await api.post<ApiResponse<SupportConversation>>(
        `/admin/support/conversations/${conversationId}/assign`,
      );
      return data.data!;
    },
    close: async (conversationId: string) => {
      const { data } = await api.post<ApiResponse<boolean>>(
        `/admin/support/conversations/${conversationId}/close`,
      );
      return data.data;
    },
    markRead: async (conversationId: string) => {
      const { data } = await api.post<ApiResponse<boolean>>(
        `/admin/support/conversations/${conversationId}/read`,
      );
      return data.data;
    },
    getUnreadCount: async () => {
      const { data } = await api.get<ApiResponse<number>>('/admin/support/unread-count');
      return data.data ?? 0;
    },
  },
};

export default supportService;
