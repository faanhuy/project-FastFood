import { buttonClasses } from './buttonStyles';
import type { ButtonProps } from './buttonStyles';

const Spinner = () => (
  <svg
    className="h-4 w-4 animate-spin"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <circle
      className="opacity-25"
      cx="12"
      cy="12"
      r="10"
      stroke="currentColor"
      strokeWidth="4"
    />
    <path
      className="opacity-75"
      fill="currentColor"
      d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
    />
  </svg>
);

export const Button = ({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  loading = false,
  leftIcon,
  rightIcon,
  className = '',
  disabled,
  type = 'button',
  children,
  ...props
}: ButtonProps) => (
  <button
    {...props}
    type={type}
    disabled={disabled || loading}
    aria-busy={loading || undefined}
    className={buttonClasses({ variant, size, fullWidth, className })}
  >
    {loading ? <Spinner /> : leftIcon}
    {children != null && <span>{children}</span>}
    {!loading && rightIcon}
  </button>
);
