/** Loại góp ý dành cho app tài xế (khớp enum FeedbackCategory ở backend). */
export type FeedbackCategory =
  | 'AppIssue'
  | 'ShipmentInfo'
  | 'CustomerContact'
  | 'CodPayment'
  | 'Safety'
  | 'WorkingConditions'
  | 'DriverSuggestion'
  | 'Other';

export type FeedbackStatus = 'New' | 'InReview' | 'Resolved' | 'Rejected';

export interface FeedbackDto {
  id: string;
  category: FeedbackCategory;
  message: string;
  rating: number | null;
  shipmentId: string | null;
  status: FeedbackStatus;
  createdAt: string;
}

/** Payload POST /feedback từ app tài xế. */
export interface SubmitFeedbackRequest {
  source: 'DriverApp';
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
