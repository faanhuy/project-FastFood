import api from './api';
import type { ApiResponse } from '../types/auth';
import type { FeedbackDto, SubmitFeedbackRequest } from '../types/feedback';

export const feedbackService = {
  submit: async (req: SubmitFeedbackRequest): Promise<FeedbackDto> => {
    const { data } = await api.post<ApiResponse<FeedbackDto>>('/feedback', req);
    return data.data;
  },

  getMine: async (): Promise<FeedbackDto[]> => {
    const { data } = await api.get<ApiResponse<FeedbackDto[]>>('/feedback/mine');
    return data.data;
  },
};
