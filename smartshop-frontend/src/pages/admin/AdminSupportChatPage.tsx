import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  FiArrowLeft,
  FiCheck,
  FiClock,
  FiMessageSquare,
  FiSend,
  FiUser,
  FiX,
} from 'react-icons/fi';
import { AdminPageLayout } from '../../components/admin/ui';
import supportService from '../../services/supportService';
import { useSupportChatHub } from '../../hooks/useSupportChatHub';
import type { SupportConversation, SupportMessage } from '../../types/support';

const STATUS_STYLE: Record<string, string> = {
  Open: 'bg-amber-50 text-amber-700',
  Pending: 'bg-amber-50 text-amber-700',
  Assigned: 'bg-sky-50 text-sky-700',
  Closed: 'bg-slate-100 text-slate-500',
};

function formatTime(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

export default function AdminSupportChatPage() {
  const { t } = useTranslation(['admin', 'common']);
  const [statusFilter, setStatusFilter] = useState('');
  const [conversations, setConversations] = useState<SupportConversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [messageLoading, setMessageLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [customerTyping, setCustomerTyping] = useState(false);
  const selectedRef = useRef<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingActiveRef = useRef(false);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  selectedRef.current = selectedId;

  const loadConversations = useCallback(
    async (silent = false) => {
      if (!silent) setListLoading(true);
      try {
        const list = await supportService.admin.getConversations(
          statusFilter || undefined,
        );
        setConversations(list);
      } catch {
        if (!silent) toast.error(t('common:supportSendFailed'));
      } finally {
        if (!silent) setListLoading(false);
      }
    },
    [statusFilter, t],
  );

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  const selectedConversation = conversations.find((item) => item.id === selectedId);

  const loadMessages = useCallback(async (conversationId: string) => {
    setMessageLoading(true);
    try {
      const list = await supportService.admin.getMessages(conversationId);
      setMessages(list);
      void supportService.admin.markRead(conversationId);
    } catch {
      setMessages([]);
    } finally {
      setMessageLoading(false);
    }
  }, []);

  const handleSelect = (conversationId: string) => {
    setSelectedId(conversationId);
    setInputValue('');
    setCustomerTyping(false);
    setConversations((prev) =>
      prev.map((item) =>
        item.id === conversationId ? { ...item, unreadForStaff: 0 } : item,
      ),
    );
    void loadMessages(conversationId);
  };

  const connectionRef = useSupportChatHub({
    enabled: true,
    conversationId: selectedId,
    onMessage: (message) => {
      if (message.conversationId === selectedRef.current) {
        setCustomerTyping(false);
        setMessages((prev) =>
          prev.some((item) => item.id === message.id) ? prev : [...prev, message],
        );
        void supportService.admin.markRead(message.conversationId);
      } else {
        void loadConversations(true);
      }
    },
    onConversationUpdated: (conversation) => {
      setConversations((prev) => {
        const exists = prev.some((item) => item.id === conversation.id);
        if (exists) {
          return prev.map((item) =>
            item.id === conversation.id ? conversation : item,
          );
        }
        return [conversation, ...prev];
      });
    },
    onTyping: (event) => {
      if (event.senderType === 'Customer' && event.conversationId === selectedRef.current) {
        setCustomerTyping(event.isTyping);
      }
    },
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, customerTyping]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, []);

  const handleInputChange = (value: string) => {
    setInputValue(value);
    if (!selectedId) return;
    const connection = connectionRef.current;
    if (!connection || connection.state !== 'Connected') return;

    if (!typingActiveRef.current) {
      typingActiveRef.current = true;
      connection.invoke('Typing', selectedId, true, null).catch(() => {});
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      typingActiveRef.current = false;
      connection.invoke('Typing', selectedId, false, null).catch(() => {});
    }, 1500);
  };

  const handleSend = async () => {
    const text = inputValue.trim();
    if (!text || !selectedId || sending) return;
    const connection = connectionRef.current;
    if (!connection || connection.state !== 'Connected') {
      toast.error(t('common:supportConnecting'));
      return;
    }

    setInputValue('');
    setSending(true);
    try {
      await connection.invoke('SendMessage', selectedId, text, null);
    } catch {
      toast.error(t('common:supportSendFailed'));
    } finally {
      setSending(false);
    }
  };

  const handleAssign = async () => {
    if (!selectedId) return;
    try {
      const updated = await supportService.admin.assign(selectedId);
      setConversations((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
    } catch {
      toast.error(t('common:supportSendFailed'));
    }
  };

  const handleCloseConversation = async () => {
    if (!selectedId) return;
    try {
      await supportService.admin.close(selectedId);
      await loadConversations(true);
    } catch {
      toast.error(t('common:supportSendFailed'));
    }
  };

  const statusLabel = (status: string) => {
    if (status === 'Open' || status === 'Pending') return t('supportStatusOpen');
    if (status === 'Assigned') return t('supportStatusAssigned');
    if (status === 'Closed') return t('supportStatusClosed');
    return status;
  };

  const filterButtons = [
    { value: '', label: t('supportStatusAll') },
    { value: 'Open', label: t('supportStatusOpen') },
    { value: 'Assigned', label: t('supportStatusAssigned') },
    { value: 'Closed', label: t('supportStatusClosed') },
  ];

  return (
    <AdminPageLayout
      title={t('navSupportChat')}
      subtitle={t('supportChatSubtitle')}
      onRefresh={() => void loadConversations()}
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* Conversation list */}
        <div
          className={`${selectedId ? 'hidden lg:flex' : 'flex'} h-[calc(100dvh-11rem)] min-h-[520px] flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm`}
        >
          <div className="border-b border-slate-100 p-3">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-800">
                {t('supportConversations')}
              </h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-500">
                {conversations.length}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {filterButtons.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setStatusFilter(item.value)}
                  className={`h-8 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                    statusFilter === item.value
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-100 text-slate-500 hover:bg-rose-50 hover:text-rose-600'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {listLoading ? (
              <div className="space-y-2 p-2">
                {Array.from({ length: 5 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-16 animate-pulse rounded-xl bg-slate-100"
                  />
                ))}
              </div>
            ) : conversations.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-slate-400">
                <FiMessageSquare size={24} />
                <p className="text-sm">{t('supportNoConversations')}</p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {conversations.map((conversation) => {
                  const active = selectedId === conversation.id;
                  return (
                    <button
                      key={conversation.id}
                      type="button"
                      onClick={() => handleSelect(conversation.id)}
                      className={`w-full rounded-xl p-3 text-left transition-colors ${
                        active
                          ? 'bg-rose-50 ring-1 ring-rose-200'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                          <FiUser size={16} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-semibold text-slate-800">
                              {conversation.customerName}
                            </p>
                            <span className="shrink-0 text-[10px] text-slate-400">
                              {formatTime(
                                conversation.lastMessageAt ?? conversation.createdAt,
                              )}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            {conversation.lastMessagePreview ||
                              t('supportEmptyMessages')}
                          </p>
                          <div className="mt-1.5 flex items-center gap-1.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                STATUS_STYLE[conversation.status] ??
                                'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {statusLabel(conversation.status)}
                            </span>
                            {conversation.unreadForStaff > 0 && (
                              <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                {conversation.unreadForStaff}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Chat pane */}
        <div
          className={`${
            selectedId ? 'flex' : 'hidden lg:flex'
          } h-[calc(100dvh-11rem)] min-h-[520px] flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm`}
        >
          {!selectedId ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-slate-400">
              <FiMessageSquare size={28} />
              <p className="text-sm">{t('supportSelectConversation')}</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-3">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 lg:hidden"
                    aria-label={t('supportBackToList')}
                  >
                    <FiArrowLeft size={16} />
                  </button>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                    <FiUser size={16} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {selectedConversation?.customerName ?? t('supportCustomer')}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {selectedConversation
                        ? statusLabel(selectedConversation.status)
                        : ''}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleAssign()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-100"
                  >
                    <FiCheck size={13} />
                    {t('supportAssignMe')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCloseConversation()}
                    disabled={selectedConversation?.status === 'Closed'}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                  >
                    <FiX size={13} />
                    {t('supportCloseConversation')}
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/60 p-4">
                {messageLoading ? (
                  <div className="space-y-3">
                    <div className="h-12 w-2/3 animate-pulse rounded-2xl bg-slate-200" />
                    <div className="ml-auto h-12 w-1/2 animate-pulse rounded-2xl bg-slate-200" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-sm text-slate-400">
                    {t('supportEmptyMessages')}
                  </div>
                ) : (
                  messages.map((message) => {
                    const isStaff = message.senderType === 'Staff';
                    return (
                      <div
                        key={message.id}
                        className={`flex ${isStaff ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-2xl px-3 py-2 text-sm shadow-sm ${
                            isStaff
                              ? 'rounded-br-md bg-rose-600 text-white'
                              : 'rounded-bl-md bg-white text-slate-700 ring-1 ring-slate-100'
                          }`}
                        >
                          <p className="mb-0.5 text-[10px] font-semibold opacity-70">
                            {isStaff
                              ? message.senderName || t('supportStaff')
                              : message.senderName || t('supportCustomer')}
                          </p>
                          <p className="whitespace-pre-wrap break-words">
                            {message.content}
                          </p>
                          <p className="mt-1 flex items-center gap-1 text-[10px] opacity-60">
                            <FiClock size={10} />
                            {formatTime(message.createdAt)}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                {customerTyping && (
                  <div className="flex justify-start">
                    <div className="rounded-2xl rounded-bl-md bg-white px-3 py-2 text-xs italic text-slate-400 shadow-sm ring-1 ring-slate-100">
                      {t('supportCustomerTyping')}
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              <div className="flex shrink-0 items-center gap-2 border-t border-slate-100 p-3">
                <input
                  value={inputValue}
                  onChange={(event) => handleInputChange(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      void handleSend();
                    }
                  }}
                  disabled={
                    sending || selectedConversation?.status === 'Closed'
                  }
                  maxLength={2000}
                  placeholder={
                    selectedConversation?.status === 'Closed'
                      ? t('supportConversationClosed')
                      : t('supportMessagePlaceholder')
                  }
                  className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-rose-300 focus:ring-2 focus:ring-rose-300/30 disabled:bg-slate-50 disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={
                    sending ||
                    !inputValue.trim() ||
                    selectedConversation?.status === 'Closed'
                  }
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white transition-colors hover:bg-rose-700 disabled:opacity-40"
                  aria-label={t('supportSend')}
                >
                  <FiSend size={16} />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </AdminPageLayout>
  );
}
