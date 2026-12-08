import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import './ConfirmDialog.css';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  body?: string;
  confirmLabel: string;
  /** Defaults to Cancel. */
  cancelLabel?: string;
  danger?: boolean;
  onConfirm(): void;
  onCancel(): void;
}

export function ConfirmDialog({ open, title, body, confirmLabel, cancelLabel, danger, onConfirm, onCancel }: ConfirmDialogProps) {
  const { t } = useTranslation();
  const id = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  // Read the latest onCancel without re-running the open effect (parents pass inline arrows).
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancelRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      opener?.focus();
    };
  }, [open]);

  if (!open) return null;
  // ponytail: no focus trap; Escape, initial focus and focus return cover the console. Add a trap if dialogs grow forms.
  return (
    <div className="confirm">
      <div className="confirm-scrim" onClick={onCancel} />
      <div
        className="confirm-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={body ? `${id}-body` : undefined}
      >
        <h2 className="t-title" id={`${id}-title`}>
          {title}
        </h2>
        {body && (
          <p className="t-body" id={`${id}-body`}>
            {body}
          </p>
        )}
        <div className="confirm-actions">
          <Button ref={cancelRef} data-testid="confirm-cancel" onClick={onCancel}>
            {cancelLabel ?? t('common.cancel')}
          </Button>
          <Button data-testid="confirm-ok" variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
