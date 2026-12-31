import { useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { FiChevronDown, FiX } from 'react-icons/fi';

export interface AdminSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface AdminSelectProps {
  options: AdminSelectOption[];
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
  searchable?: boolean;
  clearable?: boolean;
  loading?: boolean;
  disabled?: boolean;
  error?: string | null;
  className?: string;
}

export default function AdminSelect({
  options,
  value,
  onChange,
  placeholder,
  searchable = true,
  clearable = false,
  loading = false,
  disabled = false,
  error,
  className = '',
}: AdminSelectProps) {
  const { t } = useTranslation('admin');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [open]);

  const selected = options.find((option) => option.value === value);
  const showSearch = searchable && options.length > 3;
  const filtered = query.trim()
    ? options.filter((option) =>
        option.label.toLowerCase().includes(query.trim().toLowerCase()),
      )
    : options;

  const handleSelect = (option: AdminSelectOption) => {
    if (option.disabled) return;
    onChange(option.value);
    setOpen(false);
    setQuery('');
  };

  const handleClear = (event: ReactMouseEvent) => {
    event.stopPropagation();
    onChange(null);
  };

  return (
    <div ref={rootRef} className={`relative w-full ${className}`}>
      <button
        type="button"
        disabled={disabled || loading}
        onClick={() => !disabled && !loading && setOpen((prev) => !prev)}
        className={`flex h-10 w-full items-center justify-between gap-2 rounded-xl border bg-white px-3 text-left text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-rose-400/40 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400 ${
          error ? 'border-red-400' : 'border-gray-300 hover:border-gray-400'
        }`}
      >
        <span className={`min-w-0 flex-1 truncate ${selected ? 'text-gray-800' : 'text-gray-400'}`}>
          {loading
            ? t('loading', { ns: 'common' })
            : selected?.label || placeholder || t('selectPlaceholder')}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {clearable && selected && !disabled && (
            <span
              role="button"
              tabIndex={0}
              onClick={handleClear}
              className="rounded-md p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            >
              <FiX size={14} />
            </span>
          )}
          <FiChevronDown
            size={16}
            className={`text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`}
            aria-hidden
          />
        </span>
      </button>

      {open && (
        <div className="absolute z-[60] mt-1 w-full overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl">
          {showSearch && (
            <div className="border-b border-gray-100 p-2">
              <input
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('filterSearch')}
                className="h-9 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-400/30"
                autoFocus
              />
            </div>
          )}
          <div className="max-h-56 overflow-y-auto p-1">
            {!loading && filtered.length === 0 && (
              <p className="px-3 py-2 text-sm text-gray-400">{t('noOptions')}</p>
            )}
            {loading && (
              <p className="px-3 py-2 text-sm text-gray-400">
                {t('loading', { ns: 'common' })}
              </p>
            )}
            {!loading && filtered.map((option) => (
              <button
                key={option.value}
                type="button"
                disabled={option.disabled}
                onClick={() => handleSelect(option)}
                className={`flex w-full items-center rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                  option.value === value
                    ? 'bg-rose-50 font-medium text-rose-600'
                    : 'text-gray-700 hover:bg-gray-50'
                } disabled:cursor-not-allowed disabled:opacity-50`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {error && <p className="mt-1 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}
