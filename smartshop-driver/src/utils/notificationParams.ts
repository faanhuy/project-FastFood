// ParamsJson từ backend là JSON object tham số nội suy i18n: {"shipmentCode":"SHP-1"}.
export function parseNotificationParams(json: string | null): Record<string, string> {
  if (!json) return {};

  try {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    return Object.fromEntries(Object.entries(parsed).map(([key, value]) => [key, String(value)]));
  } catch {
    return {};
  }
}
