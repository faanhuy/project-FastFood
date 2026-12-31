import type { TFunction } from 'i18next';
import type { SpinPrizePublicDto } from '../../types/loyalty';
import { segmentColor, segmentFill } from './wheelColors';

export { segmentColor, segmentFill };

/** Hằng số chỉnh chuyển động vòng quay */
export const SPIN_DURATION = 8000;
export const EXTRA_TURNS = 4;

export function easeInOutSine(p: number): number {
  return -(Math.cos(Math.PI * p) - 1) / 2;
}

export function normalizeWheelDegree(value: number): number {
  return ((value % 360) + 360) % 360;
}

/** Chuẩn hóa tên giải thưởng: viết hoa đầu câu, bỏ tiền tố "giải " thừa */
export function capitalizePrizeLabel(label: string): string {
  let text = (label || '').trim();
  if (!text) return text;
  if (/^giải\s+chúc/i.test(text)) {
    text = text.replace(/^giải\s+/i, '');
  }
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Tách tối đa 2 dòng theo từ, không cắt giữa chữ; quá thì … */
export function splitWheelLabel(label: string, maxChars: number): [string, string?] {
  const clean = (label || '').trim();
  if (clean.length <= maxChars) return [clean];

  const words = clean.split(/\s+/);
  if (words.length === 1 || words[0].length > maxChars) return ['…'];

  const lines: string[] = [];
  let current = '';
  let idx = 0;
  while (idx < words.length && lines.length < 2) {
    const candidate = current ? `${current} ${words[idx]}` : words[idx];
    if (candidate.length <= maxChars) {
      current = candidate;
      idx += 1;
    } else if (!current) {
      break;
    } else {
      lines.push(current);
      current = '';
    }
  }
  if (current && lines.length < 2) lines.push(current);

  if (idx < words.length) {
    const last = lines.length > 0 ? lines[lines.length - 1] : '';
    if (last.length + 1 <= maxChars) {
      lines[lines.length - 1] = last ? `${last}…` : '…';
    } else {
      const parts = last.split(' ');
      lines[lines.length - 1] = parts.length > 1 ? `${parts.slice(0, -1).join(' ')}…` : '…';
    }
  }

  if (lines.length === 0) return ['…'];
  return [lines[0], lines[1]];
}

/** Nhãn ngắn chuẩn theo loại giải: luôn có đơn vị điểm/vé, không cắt giữa từ */
export function getShortPrizeLabel(prize: SpinPrizePublicDto, t: TFunction): string {
  switch (prize.prizeType) {
    case 'None':
      return t('spinTryAgainShort', { defaultValue: 'Thử lại' });
    case 'Points':
      return prize.points > 0
        ? t('spinShortPoints', { count: prize.points, defaultValue: `+${prize.points} điểm` })
        : t('spinTryAgainShort', { defaultValue: 'Thử lại' });
    case 'SpinTicket':
      return prize.spinTickets > 0
        ? t('spinShortTickets', { count: prize.spinTickets, defaultValue: `+${prize.spinTickets} vé` })
        : t('rewardTickets', { count: 0 });
    case 'Voucher':
      return t('rewardVoucher');
    case 'Product':
      return t('rewardProduct');
    default: {
      const words = (prize.label || '').trim().split(/\s+/);
      const kept: string[] = [];
      for (const word of words) {
        const candidate = kept.length > 0 ? `${kept.join(' ')} ${word}` : word;
        if (candidate.length <= 10) kept.push(word);
        else break;
      }
      return kept.length > 0 ? `${kept.join(' ')}${kept.join(' ').length < (prize.label || '').trim().length ? '…' : ''}` : '…';
    }
  }
}

/** Chọn nhãn hiển thị trên múi: ưu tiên label ngắn gọn, không bị dấu … trên mobile */
export function getWheelSegmentLabel(
  prize: SpinPrizePublicDto,
  t: TFunction,
  options: { compact: boolean; duplicate: boolean; repeatedMiss: boolean },
): string {
  if (options.compact || options.duplicate || options.repeatedMiss) {
    return capitalizePrizeLabel(getShortPrizeLabel(prize, t));
  }
  const label = (prize.label || '').trim();
  // Chỉ dùng label gốc nếu ngắn gọn, dễ đọc trong 1 dòng
  return capitalizePrizeLabel(label.length <= 12 ? label : getShortPrizeLabel(prize, t));
}
