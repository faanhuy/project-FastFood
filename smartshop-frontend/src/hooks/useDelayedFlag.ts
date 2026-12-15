import { useEffect, useState } from 'react';

/**
 * Chỉ bật true sau `delayMs` khi `active` còn true.
 * Dùng để tránh nhấp nháy loader khi dữ liệu về nhanh: nếu xong trước delay thì loader không bao giờ hiện.
 */
export function useDelayedFlag(active: boolean, delayMs = 150): boolean {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setVisible(true), delayMs);
    return () => clearTimeout(timer);
  }, [active, delayMs]);

  return active && visible;
}
