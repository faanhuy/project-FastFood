import i18n from '../i18n';

// Backend trả message key + params cho lỗi nghiệp vụ (vd error.delivery_*).
// Dịch key qua i18n trước; nếu thiếu bản dịch thì dùng message/errors của server.
interface ApiErrorBody {
  message?: string | null;
  errors?: string[];
  messageKey?: string | null;
  params?: Record<string, string> | null;
}

export function getApiErrorMessage(err: unknown, fallback: string): string {
  const body = (err as { response?: { data?: ApiErrorBody } })?.response?.data;
  if (!body) return fallback;

  if (body.messageKey && i18n.exists(body.messageKey)) {
    return i18n.t(body.messageKey, body.params ?? {});
  }
  if (body.errors?.length) return body.errors[0];
  if (body.message) return body.message;
  return fallback;
}
