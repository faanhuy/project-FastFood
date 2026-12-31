import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

export type PortalDropdownAlign = 'left' | 'right' | 'full-mobile';

interface PortalDropdownProps {
  open: boolean;
  /** Phần tử neo để tính vị trí popup (trigger button). */
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** Gọi khi nhấn Escape; mặc định gọi onClose. */
  onEscape?: () => void;
  /** Căn ngang: trái, phải theo anchor, hoặc full-width trên mobile (< 640px). */
  align?: PortalDropdownAlign;
  className?: string;
  id?: string;
  role?: string;
  'aria-label'?: string;
  children: ReactNode;
}

interface DropdownPosition {
  top: number;
  left: number;
  width?: number;
  maxWidth: number;
  maxHeight: number;
}

const VIEWPORT_MARGIN = 12;
const ANCHOR_GAP = 8;
const MOBILE_BREAKPOINT = 640;

/**
 * Popup render qua Portal (document.body) với z-[70] để không bị cắt bởi
 * `overflow-x-clip` của <header> và luôn nổi trên các widget nổi.
 * Tự clamp vị trí theo viewport, lật lên trên khi gần đáy, đóng khi click ngoài
 * / Escape và bám theo trigger khi resize / scroll.
 */
export default function PortalDropdown({
  open,
  anchorRef,
  onClose,
  onEscape,
  align = 'right',
  className = '',
  id,
  role,
  'aria-label': ariaLabel,
  children,
}: PortalDropdownProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<DropdownPosition | null>(null);

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    const menu = menuRef.current;
    if (!anchor || !menu) return;

    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const maxWidth = Math.max(0, vw - VIEWPORT_MARGIN * 2);
    const fullMobile = align === 'full-mobile' && vw < MOBILE_BREAKPOINT;

    // Bề rộng: full viewport trên mobile nếu full-mobile; còn lại theo nội dung
    // và bị giới hạn bởi maxWidth (inline style) để không tràn mép.
    const measuredWidth = menu.offsetWidth;
    const width = fullMobile ? maxWidth : undefined;
    const renderedWidth = fullMobile ? maxWidth : Math.min(measuredWidth, maxWidth);

    let left: number;
    if (fullMobile) {
      left = VIEWPORT_MARGIN;
    } else if (align === 'left') {
      left = rect.left;
    } else {
      left = rect.right - renderedWidth;
    }
    left = Math.max(VIEWPORT_MARGIN, Math.min(left, vw - VIEWPORT_MARGIN - renderedWidth));

    // Chiều dọc: ưu tiên mở xuống dưới, lật lên trên nếu không đủ chỗ.
    const naturalHeight = menu.scrollHeight;
    const spaceBelow = vh - rect.bottom - ANCHOR_GAP - VIEWPORT_MARGIN;
    const spaceAbove = rect.top - ANCHOR_GAP - VIEWPORT_MARGIN;
    const openUp = naturalHeight > spaceBelow && spaceAbove > spaceBelow;
    const availableHeight = Math.max(0, openUp ? spaceAbove : spaceBelow);
    const maxHeight = Math.max(0, Math.min(availableHeight, vh - VIEWPORT_MARGIN * 2));
    const top = openUp
      ? Math.max(VIEWPORT_MARGIN, rect.top - ANCHOR_GAP - Math.min(naturalHeight, maxHeight))
      : rect.bottom + ANCHOR_GAP;

    setPosition((prev) => {
      if (
        prev &&
        Math.abs(prev.top - top) < 0.5 &&
        Math.abs(prev.left - left) < 0.5 &&
        prev.width === width &&
        Math.abs(prev.maxWidth - maxWidth) < 0.5 &&
        Math.abs(prev.maxHeight - maxHeight) < 0.5
      ) {
        return prev;
      }
      return { top, left, width, maxWidth, maxHeight };
    });
  }, [align, anchorRef]);

  // Đo lại mỗi khi mở hoặc nội dung thay đổi (sau khi portal mount).
  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(raf);
  }, [open, updatePosition, children]);

  // Cập nhật vị trí khi resize / scroll (bắt cả scroll của container cha).
  useEffect(() => {
    if (!open) return;
    const handleViewportChange = () => updatePosition();
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open, updatePosition]);

  // Click ngoài (loại trừ anchor + menu) và phím Escape.
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (anchorRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (onEscape) onEscape();
      else onClose();
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, anchorRef, onClose, onEscape]);

  if (!open) return null;

  const resolvedPosition = position;

  return createPortal(
    <div
      ref={menuRef}
      id={id}
      role={role}
      aria-label={ariaLabel}
      className={`fixed z-[70] overflow-y-auto ${className}`}
      style={{
        top: resolvedPosition?.top ?? 0,
        left: resolvedPosition?.left ?? 0,
        width: resolvedPosition?.width,
        maxWidth: resolvedPosition?.maxWidth,
        maxHeight: resolvedPosition?.maxHeight,
        visibility: resolvedPosition ? 'visible' : 'hidden',
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
