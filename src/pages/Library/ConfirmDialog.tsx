import React, { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  note?: string;
  confirmLabel: string;
  confirmVariant?: 'danger' | 'warning';
  isProcessing?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  description,
  note,
  confirmLabel,
  confirmVariant = 'danger',
  isProcessing = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isProcessing) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isProcessing, onCancel]);

  if (!isOpen) return null;

  const confirmStyles =
    confirmVariant === 'warning'
      ? 'bg-amber-500 text-[#0B1326] hover:bg-amber-400'
      : 'bg-red-500 text-white hover:bg-red-600';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="library-confirm-title"
    >
      <div className="w-full max-w-md rounded-xl bg-background-light-card dark:bg-[#16243A] border border-background-light-border dark:border-[#1F2E4A] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-background-light-border dark:border-[#1F2E4A] flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-7 h-7 rounded-lg bg-red-500/15 text-red-400 flex items-center justify-center">
              <AlertTriangle size={15} />
            </div>
            <h3
              id="library-confirm-title"
              className="text-sm font-semibold text-text-light-primary dark:text-[#F3F6FC]"
            >
              {title}
            </h3>
          </div>
          <button
            type="button"
            disabled={isProcessing}
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="p-1 rounded-md text-text-light-muted dark:text-[#91A0B8] hover:text-text-light-primary dark:hover:text-[#F3F6FC] hover:bg-background-light-secondary dark:hover:bg-[#111C32] disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs">
          <p className="text-text-light-primary dark:text-[#F3F6FC] leading-relaxed">
            {description}
          </p>
          {note && (
            <p className="p-3 rounded-lg bg-background-light-secondary dark:bg-[#111C32] border border-background-light-border dark:border-[#1F2E4A] text-text-light-muted dark:text-[#91A0B8]">
              {note}
            </p>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-background-light-border dark:border-[#1F2E4A] bg-background-light-secondary/60 dark:bg-[#111C32]/60 flex items-center justify-end space-x-2.5">
          <button
            type="button"
            disabled={isProcessing}
            onClick={onCancel}
            className="px-3.5 py-1.5 rounded-lg bg-background-light-card dark:bg-[#16243A] border border-background-light-border dark:border-[#1F2E4A] text-xs font-medium text-text-light-primary dark:text-[#F3F6FC] hover:bg-background-light-hover dark:hover:bg-[#1C2C47] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isProcessing}
            onClick={onConfirm}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${confirmStyles}`}
          >
            {isProcessing ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
