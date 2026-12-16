import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FiX } from 'react-icons/fi';
import { popupService } from '../services/popupService';
import { getImageUrl } from '../utils/imageUrl';
import type { PopupBannerDto } from '../types/popup';

const DISMISS_PREFIX = 'smartshop:popup:dismissed:';

// Chỉ quảng cáo ở nơi phù hợp: trang chủ và trang sản phẩm.
// (Không hiện ở giỏ hàng, thanh toán, đơn hàng, admin, login...)
function isAllowedPath(pathname: string): boolean {
  return pathname === '/' || pathname.startsWith('/products');
}

function localDateKey(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function isDismissed(popup: PopupBannerDto): boolean {
  const key = `${DISMISS_PREFIX}${popup.id}`;
  switch (popup.frequency) {
    case 'OncePerSession':
      return sessionStorage.getItem(key) === '1';
    case 'OncePerDay':
      return localStorage.getItem(key) === localDateKey();
    case 'Always':
    default:
      return false;
  }
}

function markDismissed(popup: PopupBannerDto): void {
  const key = `${DISMISS_PREFIX}${popup.id}`;
  if (popup.frequency === 'OncePerSession') {
    sessionStorage.setItem(key, '1');
  } else if (popup.frequency === 'OncePerDay') {
    localStorage.setItem(key, localDateKey());
  }
}

type PopupTarget =
  | { kind: 'internal'; path: string }
  | { kind: 'external'; href: string };

/**
 * URL cùng origin (kể cả URL tuyệt đối như http://localhost:3000/products/x)
 * phải điều hướng nội bộ trong tab hiện tại, tránh mở tab mới rồi popup lại hiện.
 */
function resolveTarget(url: string): PopupTarget {
  try {
    const parsed = new URL(url, window.location.origin);
    if (parsed.origin === window.location.origin) {
      return { kind: 'internal', path: `${parsed.pathname}${parsed.search}${parsed.hash}` };
    }
    return { kind: 'external', href: parsed.href };
  } catch {
    return { kind: 'internal', path: url.startsWith('/') ? url : `/${url}` };
  }
}

export default function PromoPopup() {
  const { t } = useTranslation('popup');
  const location = useLocation();
  const navigate = useNavigate();
  const [popup, setPopup] = useState<PopupBannerDto | null>(null);
  const [visible, setVisible] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  // Fetch active popups once on mount and randomly pick one that was not dismissed.
  useEffect(() => {
    let cancelled = false;
    popupService
      .getActive()
      .then((list) => {
        if (cancelled) return;
        const candidates = list.filter((item) => !isDismissed(item));
        if (candidates.length === 0) return;
        const picked = candidates[Math.floor(Math.random() * candidates.length)];
        setPopup(picked);
        setVisible(true);
      })
      .catch(() => {
        // Silent: a promo popup must never break the page.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleClose = useCallback(() => {
    if (popup) markDismissed(popup);
    setVisible(false);
  }, [popup]);

  // Popup chỉ được hiện ở trang chủ / sản phẩm; khoá scroll cũng chỉ khi thực sự hiện,
  // nếu không các trang khác sẽ bị khoá body mà không thấy popup.
  const isAllowed = isAllowedPath(location.pathname);

  // Lock body scroll, focus the close button and wire ESC while the modal is open.
  useEffect(() => {
    if (!visible || !popup || !isAllowed) return;
    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible, popup, isAllowed, handleClose]);

  const handleImageClick = () => {
    if (!popup) return;
    handleClose();
    if (popup.targetUrl) {
      const target = resolveTarget(popup.targetUrl);
      if (target.kind === 'internal') navigate(target.path);
    }
  };

  if (!popup || !visible || !isAllowed) return null;

  const target = popup.targetUrl ? resolveTarget(popup.targetUrl) : null;
  const image = (
    <img
      src={getImageUrl(popup.imageUrl)}
      alt={popup.title}
      className="block h-auto max-h-[70vh] w-full object-contain"
    />
  );

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={popup.title}
        className="relative w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          ref={closeButtonRef}
          type="button"
          onClick={handleClose}
          aria-label={t('close')}
          className="absolute right-2 top-2 z-10 rounded-full bg-black/50 p-1.5 text-white transition-colors hover:bg-black/70 focus:outline-none focus:ring-2 focus:ring-white"
        >
          <FiX size={18} />
        </button>

        {target ? (
          target.kind === 'internal' ? (
            <button type="button" onClick={handleImageClick} className="block w-full">
              {image}
            </button>
          ) : (
            <a
              href={target.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleClose}
              className="block"
            >
              {image}
            </a>
          )
        ) : (
          <button type="button" onClick={handleClose} className="block w-full">
            {image}
          </button>
        )}
      </div>
    </div>
  );
}
