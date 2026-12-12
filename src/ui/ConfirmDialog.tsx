import { memo, useEffect, useRef, useState } from 'react';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  title: React.ReactNode;
  description: React.ReactNode;
  details?: React.ReactNode;
  confirmLabel?: string;
  confirmingLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  onConfirm: () => Promise<void> | void;
  onCancel: () => void;
}

export const ConfirmDialog = memo(function ConfirmDialog({
  title,
  description,
  details,
  confirmLabel = 'Confirm',
  confirmingLabel = 'Working...',
  cancelLabel = 'Cancel',
  variant = 'danger',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelBtnRef.current?.focus();
  }, []);

  const handleClose = () => {
    if (submitting) return;
    onCancel();
  };

  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onConfirm();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title={title} size="sm" onClose={handleClose}>
      <div className="flex flex-col gap-3 overflow-y-auto p-3.5">
        <p className="m-0 text-xs leading-relaxed text-text-muted">
          {description}
        </p>

        {details}

        <div className="flex justify-end gap-2 pt-1">
          <button
            ref={cancelBtnRef}
            type="button"
            className="btn-secondary btn-sm"
            disabled={submitting}
            onClick={handleClose}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`${variant === 'danger' ? 'btn-danger' : 'btn-primary'} btn-sm`}
            disabled={submitting}
            onClick={() => void handleConfirm()}
          >
            {submitting ? confirmingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
});
