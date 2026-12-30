import React from 'react';
import { cn } from '../../utils/cn';

interface ProgressBarProps {
  value: number;
  barClassName?: string;
  size?: 'sm' | 'md';
  label?: string;
  className?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  barClassName = 'bg-brand-teal dark:bg-pastel-on-aqua',
  size = 'sm',
  label,
  className,
}) => {
  const clamped = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;

  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={cn(
        'w-full rounded-full bg-surface-hover overflow-hidden',
        size === 'sm' ? 'h-2' : 'h-2.5',
        className
      )}
    >
      <div
        className={cn('h-full rounded-full transition-all duration-300', barClassName)}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
};
