import { badgeClasses } from './badgeStyles';
import type { BadgeProps } from './badgeStyles';

export const Badge = ({
  variant = 'neutral',
  size = 'sm',
  className = '',
  children,
  ...props
}: BadgeProps) => (
  <span {...props} className={badgeClasses({ variant, size, className })}>
    {children}
  </span>
);
