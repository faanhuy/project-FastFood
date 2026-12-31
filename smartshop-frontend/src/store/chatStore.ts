import { create } from 'zustand';
import toast from 'react-hot-toast';
import i18n from '@/i18n';
import chatService from '@/services/chatService';
import { getApiError } from '@/utils/errorHandler';
import type { ChatMessage } from '@/types/chat';

interface ChatStore {
  sessionId: string | null;
  messages: ChatMessage[];
  isOpen: boolean;
  isLoading: boolean;
  hasUnread: boolean;

  toggleOpen: () => void;
  open: () => void;
  close: () => void;
  markRead: () => void;
  sendMessage: (message: string) => Promise<void>;
  clearSession: () => void;
}

// Nằm ngoài state vì không ảnh hưởng đến render
let activeStream: AbortController | null = null;

export const useChatStore = create<ChatStore>((set, get) => ({
  sessionId: null,
  messages: [],
  isOpen: false,
  isLoading: false,
  hasUnread: false,

  toggleOpen: () => set((state) => ({ isOpen: !state.isOpen, hasUnread: state.isOpen ? state.hasUnread : false })),
  open: () => set({ isOpen: true, hasUnread: false }),
  close: () => set({ isOpen: false }),
  markRead: () => set({ hasUnread: false }),

  sendMessage: async (message: string) => {
    const userMessage: ChatMessage = {
      role: 'user',
      content: message,
      createdAt: new Date().toISOString(),
    };

    set((state) => ({
      messages: [...state.messages, userMessage],
      isLoading: true,
    }));

    const controller = new AbortController();
    activeStream = controller;
    let hasReply = false;

    const appendToken = (token: string) => {
      const isFirst = !hasReply;
      hasReply = true;

      set((state) => {
        if (isFirst) {
          const reply: ChatMessage = {
            role: 'assistant',
            content: token,
            createdAt: new Date().toISOString(),
          };
          return { messages: [...state.messages, reply], hasUnread: state.isOpen ? state.hasUnread : true };
        }

        const last = state.messages[state.messages.length - 1];
        return {
          messages: [...state.messages.slice(0, -1), { ...last, content: last.content + token }],
        };
      });
    };

    try {
      await chatService.streamMessage(
        message,
        get().sessionId ?? undefined,
        {
          // Sau khi bị huỷ, bỏ qua event đến trễ để không ghi vào hội thoại mới
          onSession: (sessionId) => {
            if (!controller.signal.aborted) set({ sessionId });
          },
          onToken: (token) => {
            if (!controller.signal.aborted) appendToken(token);
          },
          onError: (errorMessage) => {
            if (!controller.signal.aborted) toast.error(errorMessage);
          },
        },
        controller.signal,
      );
    } catch (error: unknown) {
      if (!controller.signal.aborted) {
        const fallbackKey = hasReply ? 'toast:chatInterrupted' : 'toast:chatFailed';
        toast.error(getApiError(error, i18n.t(fallbackKey)));
      }
    } finally {
      if (activeStream === controller) {
        activeStream = null;
        set({ isLoading: false });
      }
    }
  },

  clearSession: () => {
    activeStream?.abort();
    activeStream = null;
    set({ sessionId: null, messages: [], isLoading: false });
  },
}));
