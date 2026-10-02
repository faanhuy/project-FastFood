import { isAxiosError } from 'axios';
import api from '@/services/api';
import { parseSseBuffer } from '@/utils/sseParser';
import type { ApiResponse } from '@/types/auth';
import type { ChatMessage, ChatStreamHandlers, SendMessageResponse } from '@/types/chat';

const chatService = {
  sendMessage: async (message: string, sessionId?: string): Promise<SendMessageResponse> => {
    const response = await api.post<ApiResponse<SendMessageResponse>>('/ai/chat', { message, sessionId });
    return response.data.data!;
  },

  streamMessage: async (
    message: string,
    sessionId: string | undefined,
    handlers: ChatStreamHandlers,
    signal: AbortSignal,
  ): Promise<void> => {
    let stream: ReadableStream<Uint8Array>;

    try {
      // Adapter mặc định (XHR) không đọc dần được body, phải dùng fetch adapter
      const response = await api.post<ReadableStream<Uint8Array>>(
        '/ai/chat/stream',
        { message, sessionId },
        { adapter: 'fetch', responseType: 'stream', signal },
      );
      stream = response.data;
    } catch (error) {
      // Với responseType 'stream', body lỗi cũng là stream: đọc ra JSON để getApiError dùng được
      if (isAxiosError(error) && error.response?.data instanceof ReadableStream) {
        error.response.data = await new Response(error.response.data).json().catch(() => null);
      }
      throw error;
    }

    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finished = false;

    try {
      while (!finished) {
        const { done, value } = await reader.read();
        if (done) break;

        const parsed = parseSseBuffer(buffer + decoder.decode(value, { stream: true }));
        buffer = parsed.rest;

        for (const { event, data } of parsed.events) {
          if (event === 'session') handlers.onSession(data);
          else if (event === 'token') handlers.onToken(data);
          else if (event === 'error') {
            handlers.onError(data);
            finished = true;
          } else if (event === 'done') finished = true;
        }
      }
    } finally {
      await reader.cancel().catch(() => {});
    }

    // Stream đóng mà không có 'done' hoặc 'error' nghĩa là kết nối bị đứt giữa chừng
    if (!finished) throw new Error('chat_stream_interrupted');
  },

  getChatHistory: async (sessionId: string): Promise<ChatMessage[]> => {
    const response = await api.get<ApiResponse<ChatMessage[]>>(`/ai/chat/${sessionId}`);
    return response.data.data ?? [];
  },
};

export default chatService;
