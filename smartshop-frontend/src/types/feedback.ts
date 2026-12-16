export type FeedbackSource = 'Web' | 'DriverApp';

export type FeedbackStatus = 'New' | 'InReview' | 'Resolved' | 'Rejected';

export type FeedbackCategory =
  | 'GeneralExperience'
  | 'ProductQuality'
  | 'DeliveryExperience'
  | 'Payment'
  | 'WebsiteIssue'
  | 'FeatureRequest'
  | 'Other';

export interface FeedbackDto {
  id: string;
  userId: string;
  source: FeedbackSource;
  category: FeedbackCategory;
  subject: string | null;
  message: string;
  rating: number | null;
  contactEmail: string | null;
  contactPhone: string | null;
  orderId: string | null;
  shipmentId: string | null;
  pageUrl: string | null;
  status: FeedbackStatus;
  adminNote: string | null;
  createdAt: string;
}

export interface SubmitFeedbackRequest {
  source: FeedbackSource;
  category: FeedbackCategory;
  subject?: string;
  message: string;
  rating?: number;
  contactEmail?: string;
  contactPhone?: string;
  orderId?: string;
  shipmentId?: string;
  pageUrl?: string;
}

/** Các category áp dụng cho feedback gửi từ web (khách hàng + quản trị). */
export const WEB_FEEDBACK_CATEGORIES: FeedbackCategory[] = [
  'GeneralExperience',
  'ProductQuality',
  'DeliveryExperience',
  'Payment',
  'WebsiteIssue',
  'FeatureRequest',
  'Other',
];

export const FEEDBACK_STATUSES: FeedbackStatus[] = ['New', 'InReview', 'Resolved', 'Rejected'];

export const FEEDBACK_SOURCES: FeedbackSource[] = ['Web', 'DriverApp'];

/** Lớp Tailwind cho badge trạng thái feedback. */
export const FEEDBACK_STATUS_BADGE: Record<FeedbackStatus, string> = {
  New: 'bg-blue-100 text-blue-700',
  InReview: 'bg-amber-100 text-amber-700',
  Resolved: 'bg-green-100 text-green-700',
  Rejected: 'bg-gray-200 text-gray-600',
};
