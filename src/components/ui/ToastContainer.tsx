import React from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { useToastStore, type ToastVariant } from '../../store/useToastStore';
import { cn } from '../../utils/cn';

const VARIANT_STYLES: Record<
  ToastVariant,
  { icon: React.ElementType; border: string; iconColor: string }
> = {
  success: {
    icon: CheckCircle2,
    border: 'border-accent-secondary/45',
    iconColor: 'text-accent-secondary',
  },
  error: {
    icon: AlertCircle,
    border: 'border-status-danger/45',
    iconColor: 'text-status-danger',
  },
  warning: {
    icon: AlertTriangle,
    border: 'border-status-warning/45',
    iconColor: 'text-status-warning',
  },
  info: {
    icon: Info,
    border: 'border-accent-primary/45',
    iconColor: 'text-accent-primary',
  },
};

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed bottom-10 right-4 z-50 flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)] pointer-events-none"
    >
      {toasts.map((toast) => {
        const meta = VARIANT_STYLES[toast.variant];
        const Icon = meta.icon;
        return (
          <div
            key={toast.id}
            role="status"
            className={cn(
              'pointer-events-auto rounded-xl bg-surface-card border shadow-elevated px-3.5 py-3 flex items-start gap-2.5 text-xs',
              meta.border
            )}
          >
            <Icon size={16} className={cn('shrink-0 mt-0.5', meta.iconColor)} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-content-primary truncate">{toast.title}</p>
              {toast.message && (
                <p className="text-[11px] text-content-muted mt-0.5 line-clamp-2 break-words">
                  {toast.message}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="p-0.5 rounded text-content-muted hover:text-content-primary hover:bg-surface-hover transition-colors shrink-0"
            >
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
};
