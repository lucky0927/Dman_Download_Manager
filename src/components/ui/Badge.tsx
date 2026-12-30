import React from 'react';
import { cn } from '../../utils/cn';
import type { DownloadStatus } from '../../types';

export type BadgeTone =
  | 'primary'
  | 'secondary'
  | 'info'
  | 'warning'
  | 'danger'
  | 'neutral'
  | 'lime'
  | 'aqua'
  | 'rose'
  | 'lavender';

const TONE_CLASSES: Record<BadgeTone, string> = {
  primary: 'bg-pastel-aqua text-pastel-on-aqua border-transparent',
  secondary: 'bg-pastel-lime text-pastel-on-lime border-transparent',
  info: 'bg-pastel-lavender text-pastel-on-lavender border-transparent',
  warning: 'bg-status-warning/15 text-status-warning border-status-warning/30',
  danger: 'bg-pastel-rose text-pastel-on-rose border-transparent',
  neutral: 'bg-surface-secondary text-content-muted border-surface-border',
  lime: 'bg-pastel-lime text-pastel-on-lime border-transparent',
  aqua: 'bg-pastel-aqua text-pastel-on-aqua border-transparent',
  rose: 'bg-pastel-rose text-pastel-on-rose border-transparent',
  lavender: 'bg-pastel-lavender text-pastel-on-lavender border-transparent',
};

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

export const Badge: React.FC<BadgeProps> = ({
  tone = 'neutral',
  className,
  children,
  ...props
}) => {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap',
        TONE_CLASSES[tone],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
};

export const DOWNLOAD_STATUS_META: Record<
  DownloadStatus,
  { label: string; tone: BadgeTone; barClass: string }
> = {
  active: {
    label: 'Downloading',
    tone: 'aqua',
    barClass: 'bg-brand-teal dark:bg-pastel-on-aqua',
  },
  waiting: {
    label: 'Waiting',
    tone: 'lavender',
    barClass: 'bg-brand-teal/80 dark:bg-pastel-on-lavender',
  },
  queued: {
    label: 'Queued',
    tone: 'lavender',
    barClass: 'bg-brand-teal/70 dark:bg-pastel-on-lavender',
  },
  paused: {
    label: 'Paused',
    tone: 'warning',
    barClass: 'bg-status-warning',
  },
  completed: {
    label: 'Completed',
    tone: 'lime',
    barClass: 'bg-accent-secondary',
  },
  failed: {
    label: 'Failed',
    tone: 'rose',
    barClass: 'bg-pastel-on-rose',
  },
  removed: {
    label: 'Removed',
    tone: 'neutral',
    barClass: 'bg-content-muted/50',
  },
};
