import i18n from '../i18n';

// Locale hiển thị theo ngôn ngữ i18n hiện tại; tham số locale để test/tái sử dụng.
export function intlLocale(locale?: string): string {
  return (locale ?? i18n.language) === 'en' ? 'en-US' : 'vi-VN';
}

function relativeLocale(locale?: string): string {
  return (locale ?? i18n.language) === 'en' ? 'en' : 'vi';
}

export const formatPrice = (value: number, locale?: string): string =>
  new Intl.NumberFormat(intlLocale(locale), { style: 'currency', currency: 'VND' }).format(value);

export const formatDateTime = (value: string | null, locale?: string): string =>
  value
    ? new Intl.DateTimeFormat(intlLocale(locale), {
        dateStyle: 'short',
        timeStyle: 'short',
      }).format(new Date(value))
    : '—';

// Thời gian tương đối ("5 phút trước") cho danh sách đơn.
export const formatRelative = (value: string | null, locale?: string): string => {
  if (!value) return '—';

  const diffMs = new Date(value).getTime() - Date.now();
  if (Number.isNaN(diffMs)) return '—';

  const abs = Math.abs(diffMs);
  const rtf = new Intl.RelativeTimeFormat(relativeLocale(locale), { numeric: 'auto' });
  if (abs < 60_000) return rtf.format(Math.round(diffMs / 1000), 'second');
  if (abs < 3_600_000) return rtf.format(Math.round(diffMs / 60_000), 'minute');
  if (abs < 86_400_000) return rtf.format(Math.round(diffMs / 3_600_000), 'hour');
  return rtf.format(Math.round(diffMs / 86_400_000), 'day');
};
