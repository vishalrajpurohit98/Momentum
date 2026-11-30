import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'sm:max-w-lg',
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Dialog'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[90dvh] flex flex-col border-[3px] border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink)] shadow-[8px_8px_0px_var(--border-strong)] overflow-hidden`}
      >
        {(title || subtitle) && (
          <div className="flex items-start justify-between gap-4 px-5 py-4 border-b-[3px] border-[var(--border-strong)] bg-[var(--surface-2)]">
            <div className="min-w-0">
              {title && (
                <h2 className="font-display text-xl font-bold uppercase tracking-tight text-[var(--ink)] truncate">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="font-mono-num text-xs text-[var(--muted)] mt-0.5 truncate">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="min-h-[40px] min-w-[40px] -mr-1.5 border-2 border-[var(--border-strong)] bg-[var(--surface)] flex items-center justify-center text-[var(--ink)] hover:bg-[var(--ink)] hover:text-[var(--surface)] transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}
        <div className="overflow-y-auto px-5 py-4 flex-1">{children}</div>
      </div>
    </div>
  );
};

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel,
}) => {
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidthClass="sm:max-w-sm">
      <p className="text-sm text-[var(--ink-2)] leading-relaxed">{description}</p>
      <div className="mt-5 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="brutal-btn px-4 py-2.5 min-h-[44px] text-sm font-bold whitespace-nowrap"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`px-4 py-2.5 min-h-[44px] border-[3px] border-[var(--border-strong)] shadow-[4px_4px_0px_var(--border-strong)] font-display uppercase text-sm font-bold transition-colors whitespace-nowrap ${
            danger
              ? 'bg-[var(--danger)] text-white hover:opacity-90'
              : 'bg-[var(--accent)] text-[var(--on-accent)] hover:opacity-95'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
};
