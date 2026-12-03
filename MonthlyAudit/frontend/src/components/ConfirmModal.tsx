import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Trash2, X } from "lucide-react";
import { modalBackdropVariants, modalPanelVariants } from "../lib/motion";

export interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "warning" | "accent";
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  tone = "danger",
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onCancel]);

  const confirmBtnClass =
    tone === "danger"
      ? "bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-600/25"
      : tone === "warning"
        ? "bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/25"
        : "theme-accent-bg";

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
            if (e.target === e.currentTarget) onCancel();
          }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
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
            className="w-full max-w-md rounded-3xl border shadow-2xl p-6 space-y-5 theme-text-primary relative"
          >
            <button
              type="button"
              onClick={onCancel}
              aria-label="Fechar"
              className="absolute top-4 right-4 h-9 w-9 flex items-center justify-center rounded-xl theme-nav-inactive cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3.5 pr-8">
              <div
                className={`h-11 w-11 rounded-2xl flex items-center justify-center shrink-0 ${
                  tone === "danger"
                    ? "bg-red-500/15 text-red-400"
                    : tone === "warning"
                      ? "bg-amber-500/15 text-amber-400"
                      : "theme-pill theme-accent-text"
                }`}
              >
                {tone === "danger" ? (
                  <Trash2 className="w-5 h-5" />
                ) : (
                  <AlertTriangle className="w-5 h-5" />
                )}
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold leading-snug">{title}</h3>
                <p className="text-xs theme-text-muted leading-relaxed">{description}</p>
              </div>
            </div>

            <div
              className="flex items-center justify-end gap-2.5 pt-3 border-t"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <button type="button" onClick={onCancel} className="ui-btn ui-btn-sm ui-btn-secondary">
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className={`ui-btn ui-btn-sm ${confirmBtnClass}`}
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}