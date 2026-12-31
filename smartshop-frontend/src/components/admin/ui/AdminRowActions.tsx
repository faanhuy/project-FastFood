import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { FiMoreHorizontal } from 'react-icons/fi';

export interface AdminRowAction {
  label: ReactNode;
  onClick: () => void;
  variant?: 'view' | 'edit' | 'delete';
  disabled?: boolean;
}

interface AdminRowActionsProps {
  actions: AdminRowAction[];
}

const VARIANT_CLASSES = {
  view: 'text-slate-600 hover:bg-slate-100',
  edit: 'text-amber-600 hover:bg-amber-50',
  delete: 'text-rose-600 hover:bg-rose-50',
};

const MENU_WIDTH = 176;
const CLOSE_DELAY = 120;

export default function AdminRowActions({ actions }: AdminRowActionsProps) {
  const { t } = useTranslation('admin');
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const openMenu = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const estimatedHeight = actions.length * 36 + 12;
    let top = rect.bottom + 6;
    if (top + estimatedHeight > window.innerHeight - 8) {
      top = Math.max(8, rect.top - estimatedHeight - 6);
    }
    const left = Math.max(8, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8));
    setPosition({ top, left });
    setOpen(true);
  };

  const scheduleClose = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => setOpen(false), CLOSE_DELAY);
  };

  useEffect(() => {
    if (!open) return;

    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onClose = () => setOpen(false);

    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('scroll', onClose, true);
    window.addEventListener('resize', onClose);

    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('scroll', onClose, true);
      window.removeEventListener('resize', onClose);
    };
  }, [open]);

  useEffect(() => {
    return () => clearCloseTimer();
  }, []);

  if (actions.length === 1) {
    const action = actions[0];
    return (
      <div className="flex items-center justify-end whitespace-nowrap">
        <button
          type="button"
          onClick={action.onClick}
          disabled={action.disabled}
          className={`inline-flex h-8 items-center rounded-lg px-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
            VARIANT_CLASSES[action.variant ?? 'view']
          }`}
        >
          {action.label}
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-end whitespace-nowrap">
      <button
        ref={triggerRef}
        type="button"
        aria-label={t('actions')}
        aria-haspopup="menu"
        aria-expanded={open}
        title={t('actions')}
        onClick={() => {
          if (open) setOpen(false);
          else openMenu();
        }}
        onMouseEnter={() => {
          clearCloseTimer();
          openMenu();
        }}
        onMouseLeave={scheduleClose}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700"
      >
        <FiMoreHorizontal size={16} aria-hidden />
      </button>

      {open &&
        position &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ top: position.top, left: position.left, width: MENU_WIDTH }}
            onMouseEnter={clearCloseTimer}
            onMouseLeave={scheduleClose}
            className="fixed z-[100] rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl"
          >
            {actions.map((action, index) => (
              <button
                key={index}
                type="button"
                role="menuitem"
                disabled={action.disabled}
                onClick={() => {
                  setOpen(false);
                  action.onClick();
                }}
                className={`flex h-9 w-full items-center rounded-lg px-2.5 text-left text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  VARIANT_CLASSES[action.variant ?? 'view']
                }`}
              >
                {action.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
