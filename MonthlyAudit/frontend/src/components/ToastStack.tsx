import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { SOFTLAN_SPRING_SNAPPY } from "../lib/motion";

export type ToastTone = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
  duration?: number;
}

interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const TONE_META: Record<
  ToastTone,
  { icon: typeof CheckCircle2; color: string; bar: string }
> = {
  success: {
    icon: CheckCircle2,
    color: "text-emerald-400",
    bar: "bg-emerald-500",
  },
  error: {
    icon: XCircle,
    color: "text-red-400",
    bar: "bg-red-500",
  },
  warning: {
    icon: AlertTriangle,
    color: "text-amber-400",
    bar: "bg-amber-500",
  },
  info: {
    icon: Info,
    color: "theme-accent-text",
    bar: "bg-[var(--accent)]",
  },
};

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  return (
    <div
      aria-live="polite"
      className="fixed top-20 right-4 sm:right-6 z-[60] flex flex-col gap-2.5 w-[min(24rem,calc(100vw-2rem))] pointer-events-none"
    >
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const meta = TONE_META[t.tone];
          const IconComp = meta.icon;
          const durationSec = (t.duration ?? 3800) / 1000;

          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, x: 28, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.95, transition: { duration: 0.16 } }}
              transition={SOFTLAN_SPRING_SNAPPY}
              style={{
                backgroundColor: "var(--bg-surface-strong)",
                borderColor: "var(--border-strong)",
              }}
              className="pointer-events-auto relative overflow-hidden rounded-2xl border shadow-2xl px-4 py-3 flex items-start gap-3 theme-text-primary"
            >
              <IconComp className={`w-4 h-4 mt-0.5 shrink-0 ${meta.color}`} />
              <p className="text-xs font-semibold leading-snug flex-1">{t.message}</p>
              <button
                type="button"
                onClick={() => onDismiss(t.id)}
                aria-label="Fechar notificação"
                className="opacity-60 hover:opacity-100 transition cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>

              <motion.span
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: durationSec, ease: "linear" }}
                className={`absolute bottom-0 left-0 right-0 h-[2.5px] origin-left ${meta.bar}`}
              />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}