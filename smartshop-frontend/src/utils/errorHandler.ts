import axios from 'axios';
import i18n from '../i18n';

interface ApiErrorBody {
  errors?: string[];
  message?: string;
  messageKey?: string;
  params?: Record<string, string>;
}

// Backend có thể trả messageKey + params (vd error.delivery_*) thay vì message đã dịch.
// Dịch key qua i18n trước, sau đó mới tới errors/message của server.
function resolveError(body: ApiErrorBody): string | null {
  if (body.messageKey && i18n.exists(body.messageKey)) {
    return i18n.t(body.messageKey, body.params ?? {});
  }
  if (body.errors?.length) return body.errors[0];
  if (body.message) return body.message;
  return null;
}

/** Trả về error message đầu tiên từ Axios response, hoặc fallback nếu không parse được. */
export function getApiError(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err) && err.response?.data) {
    const resolved = resolveError(err.response.data as ApiErrorBody);
    if (resolved) return resolved;
  }
  return fallback;
}

/** Trả về mảng errors từ Axios response - dùng cho setErrors(). */
export function getApiErrors(err: unknown, fallback: string): string[] {
  if (axios.isAxiosError(err) && err.response?.data) {
    const body = err.response.data as ApiErrorBody;
    if (body.errors?.length) return body.errors;
    const resolved = resolveError(body);
    if (resolved) return [resolved];
  }
  return [fallback];
}
