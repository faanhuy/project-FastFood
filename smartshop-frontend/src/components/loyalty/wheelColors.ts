const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * Bảng màu ấm thương hiệu xoay vòng 4 tông: đỏ cam - vàng kem - trắng ngà - cam nhạt.
 * Luôn xoay vòng theo thứ tự ô để vòng quay chia múi xen kẽ rực rỡ, kể cả khi admin
 * đặt cùng một màu cho mọi giải.
 */
const WARM_PALETTE = [
  { fill: '#ff6a3d', text: '#ffffff' }, // đỏ cam
  { fill: '#fde68a', text: '#7c2d12' }, // vàng kem
  { fill: '#fff7ed', text: '#7c2d12' }, // trắng ngà
  { fill: '#fdba74', text: '#7c2d12' }, // cam nhạt
] as const;

export const DEFAULT_COLORS = WARM_PALETTE.map((item) => item.fill);

/** Màu điểm nhấn (chấm tròn trong danh sách giải) */
export function segmentColor(color: string | null | undefined, index: number): string {
  const value = color?.trim();
  if (value && HEX_COLOR.test(value)) return value;
  return WARM_PALETTE[index % WARM_PALETTE.length].fill;
}

/**
 * Màu tô ô vòng quay: luôn xoay vòng bảng màu ấm để các múi tương phản rõ ràng.
 * Không dùng màu đơn lẻ của từng giải để tránh cả vòng thành một màu cam đặc.
 */
export function segmentFill(_color: string | null | undefined, index: number): string {
  return WARM_PALETTE[index % WARM_PALETTE.length].fill;
}

/** Màu chữ trên ô: chữ trắng cho ô đậm, chữ nâu cho ô nhạt */
export function segmentTextColor(_color: string | null | undefined, index: number): string {
  return WARM_PALETTE[index % WARM_PALETTE.length].text;
}
