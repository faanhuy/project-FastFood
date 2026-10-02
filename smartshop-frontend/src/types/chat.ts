export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  createdAt?: string;
}

export interface ChatStreamHandlers {
  onSession: (sessionId: string) => void;
  onToken: (token: string) => void;
  onError: (message: string) => void;
}

export interface SendMessageResponse {
  reply: string;
  sessionId: string;
  sources: string[];
}
