import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../utils/cn';

interface LoadingStateProps {
  label?: string;
  rows?: number;
  className?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({
  label = 'Loading...',
  rows = 3,
  className,
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'rounded-[18px] bg-surface-card border border-surface-border/70 p-8 space-y-4',
        className
      )}
    >
      <div className="flex items-center justify-center gap-2 text-xs text-content-muted">
        <Loader2 size={16} className="animate-spin text-accent-primary" />
        <span>{label}</span>
      </div>
      <div className="space-y-2.5 max-w-lg mx-auto">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="h-10 rounded-xl bg-surface-secondary animate-pulse"
          />
        ))}
      </div>
    </div>
  );
};
