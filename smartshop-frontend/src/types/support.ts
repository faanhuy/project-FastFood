export type SupportSenderType = 'Customer' | 'Staff' | 'System';

export interface SupportConversation {
  id: string;
  customerId?: string | null;
  customerName: string;
  status: 'Open' | 'Pending' | 'Assigned' | 'Closed' | string;
  assignedStaffId?: string | null;
  assignedStaffName?: string | null;
  lastMessagePreview?: string | null;
  lastMessageAt?: string | null;
  unreadForCustomer: number;
  unreadForStaff: number;
  createdAt: string;
}

export interface SupportMessage {
  id: string;
  conversationId: string;
  senderType: SupportSenderType;
  senderId?: string | null;
  senderName?: string | null;
  content: string;
  createdAt: string;
}

export interface SupportSendResult {
  message: SupportMessage;
  conversation: SupportConversation;
}
