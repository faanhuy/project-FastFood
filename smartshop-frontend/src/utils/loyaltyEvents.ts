/**
 * Sự kiện nội bộ báo điểm/vé vừa thay đổi (điểm danh, đổi vé, quay).
 * Các danh sách đang mở lắng nghe để tải lại thay vì hiển thị số liệu cũ.
 */
export const LOYALTY_POINTS_CHANGED = 'loyalty:points-changed';

export function notifyLoyaltyPointsChanged() {
  window.dispatchEvent(new Event(LOYALTY_POINTS_CHANGED));
}
