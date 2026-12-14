import type { HTMLAttributes, ReactNode } from 'react';

export type BadgeVariant =
  | 'neutral'
  | 'primary'
  | 'accent'
  | 'success'
  | 'warning'
  | 'danger'
  | 'sale'
  | 'inverse'
  | 'notification';
export type BadgeSize = 'sm' | 'md';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  children?: ReactNode;
}

const variantClasses: Record<BadgeVariant, string> = {
  neutral: 'bg-surface-sunken text-text-muted',
  primary: 'bg-primary-soft text-primary',
  accent: 'bg-accent-soft text-accent-strong',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  sale: 'bg-danger-soft text-danger',
  inverse: 'bg-gray-900/80 text-white',
  notification: 'bg-rose-500 text-white',
};

const sizeClasses: Record<BadgeSize, string> = {
  sm: 'px-1.5 py-0.5 text-xs',
  md: 'px-2.5 py-1 text-sm',
};

export const badgeClasses = ({
  variant = 'neutral',
  size = 'sm',
  className = '',
}: { variant?: BadgeVariant; size?: BadgeSize; className?: string } = {}): string =>
  [
    'inline-flex items-center gap-1 rounded-full font-semibold leading-tight',
    variantClasses[variant],
    sizeClasses[size],
    className,
  ]
    .filter(Boolean)
    .join(' ');
