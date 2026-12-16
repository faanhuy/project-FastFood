import api from './api';
import type { ApiResponse } from '../types/auth';
import type { PagedResult } from '../types/product';
import type {
  FeedbackCategory,
  FeedbackDto,
  FeedbackSource,
  FeedbackStatus,
  SubmitFeedbackRequest,
} from '../types/feedback';

export interface AdminFeedbackQuery {
  page?: number;
  pageSize?: number;
  source?: FeedbackSource;
  status?: FeedbackStatus;
  category?: FeedbackCategory;
}

const feedbackService = {
  submit: async (request: SubmitFeedbackRequest): Promise<FeedbackDto> => {
    const { data } = await api.post<ApiResponse<FeedbackDto>>('/feedback', request);
    return data.data;
  },

  getMine: async (): Promise<FeedbackDto[]> => {
    const { data } = await api.get<ApiResponse<FeedbackDto[]>>('/feedback/mine');
    return data.data ?? [];
  },

  adminGetAll: async (params: AdminFeedbackQuery = {}): Promise<PagedResult<FeedbackDto>> => {
    const { data } = await api.get<ApiResponse<PagedResult<FeedbackDto>>>('/admin/feedback', {
      params,
    });
    return data.data;
  },

  adminUpdateStatus: async (
    id: string,
    status: FeedbackStatus,
    adminNote?: string
  ): Promise<FeedbackDto> => {
    const { data } = await api.patch<ApiResponse<FeedbackDto>>(`/admin/feedback/${id}/status`, {
      status,
      adminNote,
    });
    return data.data;
  },
};

export default feedbackService;
