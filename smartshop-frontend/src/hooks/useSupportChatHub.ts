import { useEffect, useRef } from 'react';
import * as signalR from '@microsoft/signalr';
import { API_BASE_URL } from '@/config/apiBaseUrl';
import { useAuthStore } from '@/store/authStore';
import type { SupportConversation, SupportMessage } from '@/types/support';

const HUB_URL = `${API_BASE_URL.replace(/\/?api\/?$/, '')}/hubs/support-chat`;

export interface SupportTypingEvent {
  conversationId: string;
  senderType: 'Customer' | 'Staff';
  senderName?: string | null;
  isTyping: boolean;
}

interface UseSupportChatHubOptions {
  enabled: boolean;
  conversationId?: string | null;
  guestToken?: string | null;
  onMessage?: (message: SupportMessage) => void;
  onConversationUpdated?: (conversation: SupportConversation) => void;
  onTyping?: (event: SupportTypingEvent) => void;
  onConnectionChange?: (connected: boolean) => void;
}

export function useSupportChatHub({
  enabled,
  conversationId,
  guestToken,
  onMessage,
  onConversationUpdated,
  onTyping,
  onConnectionChange,
}: UseSupportChatHubOptions) {
  const { accessToken } = useAuthStore();
  const connectionRef = useRef<signalR.HubConnection | null>(null);
  const conversationRef = useRef<string | null>(conversationId ?? null);
  const previousConversationRef = useRef<string | null>(null);
  const guestTokenRef = useRef<string | null>(guestToken ?? null);
  const callbacksRef = useRef({ onMessage, onConversationUpdated, onTyping, onConnectionChange });

  useEffect(() => {
    callbacksRef.current = {
      onMessage,
      onConversationUpdated,
      onTyping,
      onConnectionChange,
    };
  }, [onMessage, onConversationUpdated, onTyping, onConnectionChange]);

  useEffect(() => {
    conversationRef.current = conversationId ?? null;
    guestTokenRef.current = guestToken ?? null;
    const connection = connectionRef.current;
    if (connection && connection.state === signalR.HubConnectionState.Connected) {
      const previous = previousConversationRef.current;
      if (previous && previous !== conversationId) {
        connection.invoke('LeaveConversation', previous).catch(() => {});
      }
      if (conversationId) {
        connection
          .invoke('JoinConversation', conversationId, guestTokenRef.current)
          .catch(() => {});
      }
    }
    previousConversationRef.current = conversationId ?? null;
  }, [conversationId, guestToken]);

  useEffect(() => {
    if (!enabled) return;

    const connection = new signalR.HubConnectionBuilder()
      .withUrl(
        HUB_URL,
        accessToken
          ? { accessTokenFactory: () => accessToken }
          : {},
      )
      .withAutomaticReconnect()
      .build();

    const joinCurrent = () => {
      const id = conversationRef.current;
      if (id) {
        connection
          .invoke('JoinConversation', id, guestTokenRef.current)
          .catch(() => {});
      }
    };

    connection.on('MessageReceived', (message: SupportMessage) => {
      callbacksRef.current.onMessage?.(message);
    });

    connection.on('ConversationUpdated', (conversation: SupportConversation) => {
      callbacksRef.current.onConversationUpdated?.(conversation);
    });

    connection.on('TypingChanged', (event: SupportTypingEvent) => {
      callbacksRef.current.onTyping?.(event);
    });

    connection.onreconnected(() => {
      callbacksRef.current.onConnectionChange?.(true);
      joinCurrent();
    });

    connection.onreconnecting(() => {
      callbacksRef.current.onConnectionChange?.(false);
    });

    connection.onclose(() => {
      callbacksRef.current.onConnectionChange?.(false);
    });

    connection
      .start()
      .then(() => {
        callbacksRef.current.onConnectionChange?.(true);
        joinCurrent();
      })
      .catch(() => {
        callbacksRef.current.onConnectionChange?.(false);
      });

    connectionRef.current = connection;

    return () => {
      connectionRef.current = null;
      void connection.stop();
      callbacksRef.current.onConnectionChange?.(false);
    };
  }, [enabled, accessToken]);

  return connectionRef;
}
