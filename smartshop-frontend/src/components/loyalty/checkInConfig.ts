/**
 * Config trình bày mốc điểm danh (không chứa dữ liệu thưởng — thưởng lấy từ API).
 * Với chu kỳ 7 ngày: mobile 3 cột (Ngày 1–6 + Ngày 7 full-width),
 * desktop 4 cột (Ngày 1–4 + Ngày 5,6 và Ngày 7 span 2 lấp kín hàng cuối).
 */
export const CHECK_IN_GRID = {
  mobileCols: 3,
  desktopCols: 4,
  defaultCycleDays: 7,
  highlightLastDay: true,
} as const;

export const CHECK_IN_SPAN_3 = {
  1: 'col-span-1',
  2: 'col-span-2',
  3: 'col-span-3',
} as const;

export const CHECK_IN_SPAN_4 = {
  1: 'md:col-span-1',
  2: 'md:col-span-2',
  3: 'md:col-span-3',
  4: 'md:col-span-4',
} as const;

export function getCheckInSpans(cycleDays: number) {
  const days = Math.max(1, cycleDays);
  const mobileSpan = CHECK_IN_GRID.mobileCols - ((days - 1) % CHECK_IN_GRID.mobileCols);
  const desktopSpan = CHECK_IN_GRID.desktopCols - ((days - 1) % CHECK_IN_GRID.desktopCols);
  const isFinalGift = CHECK_IN_GRID.highlightLastDay && days > 4 && (mobileSpan > 1 || desktopSpan > 1);
  return {
    mobileSpan: mobileSpan as 1 | 2 | 3,
    desktopSpan: desktopSpan as 1 | 2 | 3 | 4,
    isFinalGift,
  };
}

export const CHECK_IN_STATE_STYLE = {
  done: 'border-emerald-400 bg-emerald-50/80',
  today: 'checkin-today-pulse border-amber-400 bg-gradient-to-b from-amber-50 to-orange-50',
  next: 'checkin-next-shimmer border-amber-400 bg-gradient-to-b from-amber-50 to-orange-50',
  locked: 'border-slate-200 bg-slate-50',
} as const;
