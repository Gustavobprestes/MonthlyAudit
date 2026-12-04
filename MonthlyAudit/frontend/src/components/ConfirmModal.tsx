import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Trash2, X } from "lucide-react";
import { modalBackdropVariants, modalPanelVariants } from "../lib/motion";

export interface ConfirmModalProps {
  open: boolean;
  title: string;
  message?: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "warning" | "info";
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
  onClose?: () => void;
  onCancel?: () => void;
}

export function ConfirmModal({
  open,
  title,
  message,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  tone = "danger",
  busy = false,
  onConfirm,
  onClose,
  onCancel,
}: ConfirmModalProps) {
  const handleDismiss = () => {
    if (busy) return;
    if (onClose) onClose();
    else if (onCancel) onCancel();
  };

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        if (onClose) onClose();
        else if (onCancel) onCancel();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, busy, onClose, onCancel]);

  const bodyText = message ?? description ?? "";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          data-lenis-prevent
          variants={modalBackdropVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleDismiss();
          }}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 backdrop-blur-md p-4"
        >
          <motion.div
            variants={modalPanelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            style={{
              backgroundColor: "var(--bg-surface-strong)",
              borderColor: "var(--border-strong)",
            }}
            className="squircle-card max-w-md w-full p-6 space-y-5 border shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border ${
                    tone === "danger"
                      ? "bg-red-500/15 border-red-500/30 text-red-400"
                      : "bg-amber-500/15 border-amber-500/30 text-amber-400"
                  }`}
                >
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold leading-snug">{title}</h3>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleDismiss}
                aria-label="Fechar confirmação"
                className="h-8 w-8 flex items-center justify-center rounded-xl theme-nav-inactive cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {bodyText && (
              <p className="text-xs theme-text-muted leading-relaxed">{bodyText}</p>
            )}

            <div
              className="pt-3 border-t flex items-center justify-end gap-2.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <button
                type="button"
                disabled={busy}
                onClick={handleDismiss}
                className="ui-btn ui-btn-sm ui-btn-secondary"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onConfirm}
                className={`ui-btn ui-btn-sm text-white shadow-lg ${
                  tone === "danger"
                    ? "bg-red-600 hover:bg-red-500"
                    : "bg-amber-600 hover:bg-amber-500"
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                {busy ? "Processando..." : confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}