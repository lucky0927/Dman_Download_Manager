import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';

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
  const iconTone =
    confirmVariant === 'warning'
      ? 'bg-status-warning/15 text-status-warning'
      : 'bg-pastel-rose text-pastel-on-rose';

  const confirmBtnClass =
    confirmVariant === 'warning'
      ? 'bg-amber-500 text-[#111215] hover:bg-amber-400'
      : 'bg-red-600 text-white hover:bg-red-700';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      title={title}
      ariaLabelledBy="library-confirm-title"
      maxWidthClass="max-w-md"
      disableClose={isProcessing}
      icon={
        <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${iconTone}`}>
          <AlertTriangle size={15} />
        </div>
      }
      footer={
        <div className="w-full flex items-center justify-end gap-2.5">
          <Button variant="secondary" size="sm" disabled={isProcessing} onClick={onCancel}>
            Cancel
          </Button>
          <button
            type="button"
            disabled={isProcessing}
            onClick={onConfirm}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition-all disabled:opacity-50 dh-focus-ring ${confirmBtnClass}`}
          >
            {isProcessing ? 'Processing...' : confirmLabel}
          </button>
        </div>
      }
    >
      <div className="p-5 space-y-3 text-xs">
        <p className="text-content-primary leading-relaxed">{description}</p>
        {note && (
          <p className="p-3 rounded-xl bg-surface-secondary border border-surface-border text-content-muted">
            {note}
          </p>
        )}
      </div>
    </Modal>
  );
};
