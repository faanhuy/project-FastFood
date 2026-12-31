import { useEffect, useState } from 'react';
import { useMobileUiStore } from '../store/useMobileUiStore';

/**
 * Ẩn thanh hành động mobile khi cuộn xuống, hiện lại khi cuộn lên hoặc chạm đáy trang.
 * Dùng chung state `scrollHidden` do scroll-hide controller trong Navbar cập nhật.
 */
export function useMobileActionBarHidden(): boolean {
  const scrollHidden = useMobileUiStore((s) => s.scrollHidden);
  const [atBottom, setAtBottom] = useState(false);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const doc = document.documentElement;
      const remaining = doc.scrollHeight - window.scrollY - window.innerHeight;
      setAtBottom(remaining <= 24);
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
  }, []);

  return scrollHidden && !atBottom;
}
