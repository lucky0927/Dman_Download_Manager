import React from 'react';
import { cn } from '../../utils/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'chip' | 'ghost' | 'danger' | 'warning';
export type ButtonSize = 'xs' | 'sm' | 'md';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-accent-primary text-accent-primary-contrast font-semibold shadow-sm hover:bg-accent-primary-hover',
  secondary:
    'bg-surface-card border border-surface-border text-content-primary font-semibold hover:bg-surface-hover',
  chip:
    'bg-surface-hover text-content-primary font-semibold hover:opacity-90',
  ghost:
    'bg-transparent text-content-muted hover:text-content-primary hover:bg-surface-hover/80 font-medium',
  danger:
    'bg-pastel-rose text-pastel-on-rose font-semibold hover:opacity-90',
  warning:
    'bg-status-warning/15 border border-status-warning/35 text-status-warning font-semibold hover:bg-status-warning/25',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'px-3 py-1.5 text-[11px] rounded-full',
  sm: 'px-4 py-2 text-xs rounded-full',
  md: 'px-5 py-2.5 text-sm rounded-full',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'sm',
  type = 'button',
  className,
  children,
  ...props
}) => {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 transition-all duration-150 dh-focus-ring disabled:opacity-50 disabled:pointer-events-none active:scale-[0.99]',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
};
