import { useState } from 'react';
import { useTranslation } from 'react-i18next';

interface Props {
  text: string;
  className?: string;
}

/** Mô tả dài có nút Xem thêm / Thu gọn, mặc định giới hạn 3 dòng. */
export default function ExpandableDescription({ text, className = '' }: Props) {
  const { t } = useTranslation('product');
  const [expanded, setExpanded] = useState(false);
  const isLong = text.length > 150;

  if (!text) return null;

  return (
    <div className={className}>
      <div className="relative">
        <p className={`text-sm leading-relaxed text-text-muted ${!expanded && isLong ? 'line-clamp-3' : ''}`}>
          {text}
        </p>
        {isLong && !expanded && (
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-surface to-transparent"
            aria-hidden="true"
          />
        )}
      </div>
      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary transition-colors hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
          aria-expanded={expanded}
        >
          {expanded
            ? `${t('collapseDesc', { defaultValue: 'Thu gọn' })} ▴`
            : `${t('seeMoreDesc', { defaultValue: 'Xem thêm' })} ▾`}
        </button>
      )}
    </div>
  );
}
