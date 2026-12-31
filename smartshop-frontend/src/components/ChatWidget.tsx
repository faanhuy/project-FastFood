import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { FiMessageCircle, FiX, FiSend, FiTrash2 } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { useChatStore } from '@/store/chatStore';
import { useAuthStore } from '@/store/authStore';
import { useLoyaltyWidgetStore } from '@/store/useLoyaltyWidgetStore';
import supportService from '@/services/supportService';
import { useSupportChatHub } from '@/hooks/useSupportChatHub';
import type { SupportMessage } from '@/types/support';

const GUEST_TOKEN_KEY = 'smartshop-support-guest';

function getGuestToken(): string {
  try {
    const existing = sessionStorage.getItem(GUEST_TOKEN_KEY);
    if (existing) return existing;
    const token =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    sessionStorage.setItem(GUEST_TOKEN_KEY, token);
    return token;
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

export default function ChatWidget() {
  const { t } = useTranslation('common');
  const location = useLocation();
  const { isOpen, messages, isLoading, toggleOpen, sendMessage, clearSession } = useChatStore();
  const user = useAuthStore((state) => state.user);
  // Khi sheet/modal Điểm danh & Vòng quay mở, ẩn nút chat nổi để không che nội dung.
  const loyaltyDialogOpen = useLoyaltyWidgetStore((state) => state.dialogOpen);

  const [mode, setMode] = useState<'ai' | 'support'>('ai');
  const [guestToken] = useState(() => getGuestToken());
  const [supportConversationId, setSupportConversationId] = useState<string | null>(null);
  const [supportMessages, setSupportMessages] = useState<SupportMessage[]>([]);
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportConnected, setSupportConnected] = useState(false);
  const [staffTyping, setStaffTyping] = useState(false);

  const [inputValue, setInputValue] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const typingActiveRef = useRef(false);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const displayName = user
    ? `${user.firstName} ${user.lastName}`.trim() || user.email
    : undefined;

  const connectionRef = useSupportChatHub({
    enabled: mode === 'support' && isOpen && Boolean(supportConversationId),
    conversationId: supportConversationId,
    guestToken,
    onMessage: (msg) => {
      setStaffTyping(false);
      setSupportMessages((prev) =>
        prev.some((item) => item.id === msg.id) ? prev : [...prev, msg],
      );
    },
    onTyping: (event) => {
      if (event.senderType === 'Staff' && event.conversationId === supportConversationId) {
        setStaffTyping(event.isTyping);
      }
    },
    onConnectionChange: setSupportConnected,
  });

  // Load support conversation + messages when switching to live support
  useEffect(() => {
    if (!isOpen || mode !== 'support') return;
    let cancelled = false;

    const load = async () => {
      setSupportLoading(true);
      try {
        let conversationId = supportConversationId;
        if (!conversationId) {
          const conversation = await supportService.startConversation(
            guestToken,
            displayName,
          );
          if (cancelled) return;
          conversationId = conversation.id;
          setSupportConversationId(conversation.id);
        }

        const list = await supportService.getMessages(conversationId, guestToken);
        if (cancelled) return;
        setSupportMessages(list);
        void supportService.markRead(conversationId, guestToken);
      } catch {
        if (!cancelled) toast.error(t('supportSendFailed'));
      } finally {
        if (!cancelled) setSupportLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [isOpen, mode, supportConversationId, displayName, guestToken, t]);

  const renderedMessages =
    mode === 'ai'
      ? messages
      : supportMessages.map((msg) => ({
          role: msg.senderType === 'Customer' ? ('user' as const) : ('assistant' as const),
          content: msg.content,
          createdAt: msg.createdAt,
        }));

  const loading = mode === 'ai' ? isLoading : supportLoading;

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [renderedMessages, loading]);

  // Focus input when panel opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, []);

  // Ẩn hoàn toàn Chat nổi trong khu vực Admin để không che cột Thao tác.
  if (location.pathname === '/admin' || location.pathname.startsWith('/admin/')) {
    return null;
  }

  const handleToggle = () => {
    toggleOpen();
  };

  const handleSend = async () => {
    const text = inputValue.trim();
    if (!text || loading) return;

    if (mode === 'ai') {
      setInputValue('');
      await sendMessage(text);
      return;
    }

    if (!supportConversationId) return;
    setInputValue('');
    setSupportLoading(true);

    try {
      const connection = connectionRef.current;
      if (
        connection &&
        connection.state === 'Connected'
      ) {
        await connection.invoke('SendMessage', supportConversationId, text, guestToken);
      } else {
        const result = await supportService.sendMessage(
          supportConversationId,
          text,
          guestToken,
          displayName,
        );
        setSupportMessages((prev) =>
          prev.some((item) => item.id === result.message.id)
            ? prev
            : [...prev, result.message],
        );
      }
    } catch {
      toast.error(t('supportSendFailed'));
    } finally {
      setSupportLoading(false);
    }
  };

  const handleInputChange = (value: string) => {
    setInputValue(value);
    if (mode !== 'support' || !supportConversationId) return;

    const connection = connectionRef.current;
    if (!connection || connection.state !== 'Connected') return;

    if (!typingActiveRef.current) {
      typingActiveRef.current = true;
      connection
        .invoke('Typing', supportConversationId, true, guestToken)
        .catch(() => {});
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      typingActiveRef.current = false;
      connection
        .invoke('Typing', supportConversationId, false, guestToken)
        .catch(() => {});
    }, 1500);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void handleSend();
    }
  };

  return (
    <>
      {/* Chat panel */}
      {isOpen && (
        <div className="fixed bottom-[calc(9.25rem+env(safe-area-inset-bottom,0px))] right-4 left-4 z-50 mx-auto flex h-[min(500px,calc(100dvh-13rem))] max-w-[22rem] flex-col overflow-hidden rounded-3xl border border-border bg-surface shadow-2xl shadow-rose-900/10 sm:bottom-24 sm:left-auto sm:right-6 sm:mx-0 sm:h-[500px]">
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between bg-gradient-to-r from-rose-600 via-rose-500 to-amber-500 px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20">
                <FiMessageCircle size={16} aria-hidden="true" />
              </span>
              <div>
                <span className="block text-sm font-semibold leading-tight">
                  {mode === 'ai' ? t('assistant') : t('supportTitle')}
                </span>
                <span className="block text-[11px] text-white/80">
                  {mode === 'ai'
                    ? t('assistantSubtitle')
                    : supportConnected
                      ? t('supportOnline')
                      : t('supportConnecting')}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {mode === 'ai' && (
                <button
                  onClick={clearSession}
                  className="rounded-full p-2 text-white/80 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                  title={t('clearChat')}
                  aria-label={t('clearChat')}
                >
                  <FiTrash2 size={15} />
                </button>
              )}
              <button
                onClick={handleToggle}
                className="rounded-full p-2 text-white/80 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                title={t('closeAssistant')}
                aria-label={t('closeAssistant')}
              >
                <FiX size={18} />
              </button>
            </div>
          </div>

          {/* Mode switch */}
          <div className="flex shrink-0 gap-1 border-b border-border bg-surface px-3 py-2">
            {(
              [
                { key: 'ai' as const, label: t('supportModeAi') },
                { key: 'support' as const, label: t('supportModeLive') },
              ]
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setMode(item.key);
                  if (item.key === 'ai') setStaffTyping(false);
                }}
                className={`h-9 flex-1 rounded-xl text-xs font-semibold transition-colors ${
                  mode === item.key
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'bg-surface-muted text-text-subtle hover:text-text'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Messages area */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-surface-muted/40 px-3 py-3">
            {renderedMessages.length === 0 && (
              <div className="flex h-full flex-col items-center justify-center gap-2 py-8 text-center text-text-subtle">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                  <FiMessageCircle size={24} aria-hidden="true" />
                </span>
                <p className="text-sm font-medium text-text">
                  {mode === 'ai' ? t('hello') : t('supportTitle')}
                </p>
                <p className="max-w-[14rem] text-xs text-text-subtle">
                  {mode === 'ai' ? t('chatPlaceholderWidget') : t('supportEmpty')}
                </p>
              </div>
            )}

            {renderedMessages.map((msg, idx) => (
              <div
                key={`${msg.createdAt ?? idx}-${idx}`}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[78%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'rounded-br-md bg-primary text-on-primary'
                      : 'rounded-bl-md bg-surface text-text shadow-sm ring-1 ring-border'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}

            {/* Loading indicator */}
            {loading && renderedMessages[renderedMessages.length - 1]?.role !== 'assistant' && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-md bg-surface px-4 py-3 shadow-sm ring-1 ring-border">
                  <div className="flex items-center gap-1">
                    <span className="h-2 w-2 animate-bounce rounded-full bg-primary/50 [animation-delay:-0.3s]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-primary/50 [animation-delay:-0.15s]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-primary/50" />
                  </div>
                </div>
              </div>
            )}

            {mode === 'support' && staffTyping && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-md bg-surface px-3 py-2 text-xs italic text-text-subtle shadow-sm ring-1 ring-border">
                  {t('supportStaffTyping')}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input area */}
          <div className="flex shrink-0 items-center gap-2 border-t border-border bg-surface px-3 py-2.5">
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={loading}
              maxLength={1000}
              placeholder={
                mode === 'ai' ? t('chatPlaceholder') : t('supportInputPlaceholder')
              }
              className="flex-1 rounded-xl border border-border bg-surface-muted px-3 py-2 text-sm text-text outline-none transition placeholder:text-text-subtle focus:border-primary/40 focus:ring-2 focus:ring-ring/30 disabled:opacity-60"
            />
            <button
              onClick={handleSend}
              disabled={loading || !inputValue.trim()}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary transition-colors hover:bg-primary-hover disabled:bg-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title={t('send', { defaultValue: 'Send' })}
              aria-label={t('send', { defaultValue: 'Send' })}
            >
              <FiSend size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Floating toggle button (desktop only; mobile uses FloatingActions) */}
      {!loyaltyDialogOpen && (
        <button
          onClick={handleToggle}
          className="floating-widget fixed bottom-5 right-5 z-30 hidden h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-gradient-to-br from-rose-600 to-rose-500 text-white shadow-lg shadow-rose-900/20 ring-4 ring-white/70 transition-all hover:-translate-y-0.5 hover:shadow-xl active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:flex"
          title={isOpen ? t('closeAssistant') : t('assistant')}
          aria-label={isOpen ? t('closeAssistant') : t('assistant')}
          aria-expanded={isOpen}
        >
          {isOpen ? <FiX size={22} /> : <FiMessageCircle size={22} />}
          {!isOpen && messages.length === 0 && (
            <span
              className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-amber-400 ring-2 ring-white"
              aria-hidden="true"
            />
          )}
        </button>
      )}
    </>
  );
}
