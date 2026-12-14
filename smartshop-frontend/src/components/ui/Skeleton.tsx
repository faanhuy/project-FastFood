import React from 'react';

export interface SkeletonProps {
  className?: string;
  width?: string | number;
  height?: string | number;
  rounded?: boolean;
  count?: number;
}

const formatDimension = (value?: string | number): string | undefined => {
  if (typeof value === 'number') return `${value}px`;
  return value;
};

export const Skeleton: React.FC<SkeletonProps> = ({
  className = '',
  width,
  height,
  rounded = false,
  count = 1,
}) => {
  const style: React.CSSProperties = {
    width: formatDimension(width),
    height: formatDimension(height),
  };

  const baseClass = 'animate-pulse bg-gray-200 dark:bg-gray-700';
  const roundedClass = rounded ? 'rounded-full' : 'rounded-md';

  return (
    <div className="space-y-2">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          style={style}
          className={`${baseClass} ${roundedClass} ${className}`}
        />
      ))}
    </div>
  );
};

export const SkeletonTable: React.FC<{
  rows?: number;
  cols?: number;
}> = ({ rows = 5, cols = 5 }) => {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <div key={rowIdx} className="flex gap-3">
          {Array.from({ length: cols }).map((_, colIdx) => (
            <Skeleton
              key={`${rowIdx}-${colIdx}`}
              width="100%"
              height={32}
              className="flex-1"
            />
          ))}
        </div>
      ))}
    </div>
  );
};

export const SkeletonCard: React.FC<{ count?: number }> = ({
  count = 3,
}) => {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="bg-white dark:bg-gray-900 rounded-lg p-4 space-y-3">
          <Skeleton width="100%" height={200} className="rounded-lg" />
          <Skeleton width="60%" height={20} />
          <Skeleton width="100%" height={16} />
          <Skeleton width="80%" height={16} />
        </div>
      ))}
    </div>
  );
};

/** Khối xám đơn lẻ — dùng cho các skeleton có layout riêng. */
const SkeletonBlock: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`animate-pulse bg-gray-200 rounded ${className}`} />
);

export const SkeletonProductCard: React.FC = () => {
  return (
    <div className="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100 p-3">
      <SkeletonBlock className="w-full aspect-square mb-3" />
      <SkeletonBlock className="h-4 w-3/4 mb-2" />
      <SkeletonBlock className="h-3 w-1/2 mb-3" />
      <SkeletonBlock className="h-8 w-full rounded-full" />
    </div>
  );
};

export const SkeletonCartSummary: React.FC = () => {
  return (
    <div className="bg-white rounded-2xl shadow-sm p-6 space-y-3">
      <SkeletonBlock className="h-5 w-1/3 mb-4" />
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-3">
          <SkeletonBlock className="w-10 h-10 rounded-lg shrink-0" />
          <div className="flex-1 space-y-1.5">
            <SkeletonBlock className="h-3 w-3/4" />
            <SkeletonBlock className="h-3 w-1/2" />
          </div>
          <SkeletonBlock className="h-4 w-14 shrink-0" />
        </div>
      ))}
      <div className="border-t pt-3 space-y-2">
        <SkeletonBlock className="h-3 w-full" />
        <SkeletonBlock className="h-3 w-full" />
        <SkeletonBlock className="h-5 w-full" />
      </div>
    </div>
  );
};

export const SkeletonAddressList: React.FC = () => {
  return (
    <div className="space-y-2">
      {[1, 2].map((i) => (
        <div key={i} className="p-3 rounded-xl border-2 border-gray-100">
          <div className="flex items-start gap-3">
            <SkeletonBlock className="w-4 h-4 rounded-full mt-0.5 shrink-0" />
            <div className="flex-1 space-y-1.5">
              <SkeletonBlock className="h-3 w-1/2" />
              <SkeletonBlock className="h-3 w-3/4" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
