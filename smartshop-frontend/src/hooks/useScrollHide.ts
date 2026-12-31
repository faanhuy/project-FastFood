import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { useMobileUiStore } from '../store/useMobileUiStore';

/** Cuộn xuống quá ngưỡng này (px) thì mới được phép ẩn thanh. */
export const SCROLL_HIDE_OFFSET = 50;
/** Ngưỡng chống rung: đổi hướng cuộn phải lệch tối thiểu 12px mới ẩn/hiện. */
export const SCROLL_DIRECTION_THRESHOLD = 12;

/**
 * Điều khiển ẩn/hiện theo hướng cuộn cho Header và thanh tìm kiếm/lọc.
 *
 * Chỉ mount MỘT lần duy nhất (trong Navbar) để mọi thanh sticky dùng chung một
 * trạng thái trong `useMobileUiStore`, nhờ vậy Header và thanh lọc luôn trượt
 * cùng nhịp và không đè lên nhau.
 *
 * - Cuộn xuống qua ngưỡng ~50px: ẩn.
 * - Cuộn lên: hiện lại.
 * - Về đầu trang (scrollY <= 50): luôn hiện.
 * - Đang có lock (dropdown/modal/ô tìm kiếm đang mở): luôn hiện.
 */
export function useScrollHideController(): boolean {
  const scrollHidden = useMobileUiStore((s) => s.scrollHidden);
  const scrollLocks = useMobileUiStore((s) => s.scrollLocks);
  const lastScrollYRef = useRef(0);

  useEffect(() => {
    const setScrollHidden = useMobileUiStore.getState().setScrollHidden;
    lastScrollYRef.current = window.scrollY;

    // Đang giữ thanh (mở dropdown/modal/focus ô tìm kiếm) → ép hiện, không theo dõi cuộn.
    if (scrollLocks > 0) {
      setScrollHidden(false);
      return;
    }

    let frame = 0;

    const evaluate = () => {
      frame = 0;
      const y = window.scrollY;
      const store = useMobileUiStore.getState();

      // Lock vừa được bật giữa 2 frame → bỏ qua, chờ effect chạy lại.
      if (store.scrollLocks > 0) {
        lastScrollYRef.current = y;
        return;
      }

      // Về đầu trang (hoặc gần đầu trang): luôn hiển thị đầy đủ.
      if (y <= SCROLL_HIDE_OFFSET) {
        if (store.scrollHidden) store.setScrollHidden(false);
        lastScrollYRef.current = y;
        return;
      }

      const delta = y - lastScrollYRef.current;
      if (Math.abs(delta) < SCROLL_DIRECTION_THRESHOLD) return;

      const shouldHide = delta > 0;
      if (shouldHide !== store.scrollHidden) store.setScrollHidden(shouldHide);
      lastScrollYRef.current = y;
    };

    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(evaluate);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [scrollLocks]);

  return scrollHidden;
}

/**
 * Giữ thanh sticky không tự ẩn khi `locked` = true
 * (dropdown bộ lọc, modal, ô tìm kiếm đang focus...).
 */
export function useScrollHideLock(locked: boolean): void {
  useEffect(() => {
    if (!locked) return;
    const { lockScrollHide, unlockScrollHide } = useMobileUiStore.getState();
    lockScrollHide();
    return () => unlockScrollHide();
  }, [locked]);
}

/**
 * Kiểm tra thanh sticky đã "ghim" ở `top` chưa.
 * Thanh chỉ được ẩn khi đã ghim; lúc còn nằm trong luồng tài liệu (phía dưới
 * banner) thì nó cuộn đi tự nhiên cùng nội dung, không bị dịch lung tung.
 */
export function useStickyStuck(ref: RefObject<HTMLElement | null>, top: number): boolean {
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      // rect.top đã tính cả transform nên khi đang ẩn (rect âm) vẫn coi là đang ghim.
      setStuck(el.getBoundingClientRect().top <= top + 1);
    };
    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(measure);
    };

    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [ref, top]);

  return stuck;
}
