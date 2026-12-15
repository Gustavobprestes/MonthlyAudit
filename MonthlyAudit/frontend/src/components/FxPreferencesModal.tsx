import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Box,
  Layers,
  Maximize2,
  MousePointer2,
  ScrollText,
  Sparkles,
  X,
} from "lucide-react";
import {
  DEFAULT_FX_PREFERENCES,
  type FxPreferences,
} from "../lib/fxPrefs";
import { modalBackdropVariants, modalPanelVariants } from "../lib/motion";

interface FxPreferencesModalProps {
  open: boolean;
  userName: string;
  userEmail?: string;
  prefs: FxPreferences;
  onChange: (next: FxPreferences) => void;
  onClose: () => void;
}

interface ToggleRowSpec {
  key: keyof FxPreferences;
  label: string;
  description: string;
  Icon: typeof Sparkles;
}

const FX_TOGGLES: readonly ToggleRowSpec[] = [
  {
    key: "backgroundShader",
    label: "Fundo animado",
    description: "Ondas interativas em segundo plano na tela.",
    Icon: Layers,
  },
  {
    key: "customCursor",
    label: "Cursor personalizado",
    description: "Anel e ponto reativos que acompanham o mouse.",
    Icon: MousePointer2,
  },
  {
    key: "cursorSpotlight",
    label: "Glow no cursor",
    description: "Luz radial suave seguindo o ponteiro.",
    Icon: Sparkles,
  },
  {
    key: "tiltCards",
    label: "Inclinação 3D nos cartões",
    description: "Efeito sutil de profundidade ao passar o mouse.",
    Icon: Box,
  },
  {
    key: "smoothScroll",
    label: "Rolagem suave",
    description: "Deslizamento contínuo ao usar a rodinha do mouse.",
    Icon: ScrollText,
  },
  {
    key: "compactDensity",
    label: "Visualização compacta",
    description: "Reduz a escala geral para caber mais conteúdo na tela.",
    Icon: Maximize2,
  },
];

export function FxPreferencesModal({
  open,
  userName,
  userEmail,
  prefs,
  onChange,
  onClose,
}: FxPreferencesModalProps) {
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Isola o evento wheel no nível nativo do DOM antes que chegue à window (Lenis / SmoothScroll)
  useEffect(() => {
    if (!open) return;
    const el = scrollAreaRef.current;
    if (!el) return;

    const stopNativeWheel = (e: WheelEvent) => {
      e.stopPropagation();
    };

    el.addEventListener("wheel", stopNativeWheel, { passive: true });
    return () => el.removeEventListener("wheel", stopNativeWheel);
  }, [open]);

  const toggleKey = (key: keyof FxPreferences) => {
    onChange({ ...prefs, [key]: !prefs[key] });
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          data-lenis-prevent
          variants={modalBackdropVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          onClick={onClose}
          className="fixed inset-0 z-[120] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            data-lenis-prevent
            variants={modalPanelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Configurações visuais da conta"
            className="w-full max-w-lg rounded-[26px] border p-5 sm:p-6 shadow-2xl space-y-4"
            style={{
              backgroundColor: "var(--bg-surface, #111622)",
              borderColor: "var(--border-strong, rgba(255,255,255,0.16))",
            }}
          >
            {/* Cabeçalho com dados do usuário */}
            <div
              className="flex items-start justify-between gap-3 pb-3.5 border-b"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="min-w-0">
                <div className="text-xs font-mono theme-accent-text font-semibold">
                  Preferências visuais
                </div>
                <h2 className="text-lg font-black tracking-tight theme-text-primary truncate mt-0.5">
                  {userName || "Minha conta"}
                </h2>
                {userEmail && (
                  <p className="text-xs theme-text-muted truncate">{userEmail}</p>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar configurações"
                className="w-9 h-9 rounded-xl theme-pill flex items-center justify-center theme-text-muted hover:text-[var(--text-primary)] transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Lista de switches individuais com scroll nativo isolado */}
            <div
              ref={scrollAreaRef}
              data-lenis-prevent
              data-lenis-prevent-wheel
              className="space-y-2 max-h-[76vh] overflow-y-auto overscroll-contain pr-1"
            >
              {FX_TOGGLES.map(({ key, label, description, Icon }) => {
                const enabled = prefs[key];
                return (
                  <div
                    key={key}
                    className="p-3 rounded-2xl border flex items-center justify-between gap-4"
                    style={{
                      backgroundColor: "var(--bg-elevated, #161c2a)",
                      borderColor: enabled
                        ? "color-mix(in oklch, var(--accent) 35%, var(--border-subtle))"
                        : "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-xl theme-pill theme-accent-text flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold theme-text-primary">{label}</div>
                        <div className="text-xs theme-text-muted leading-snug">
                          {description}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-label={label}
                      onClick={() => toggleKey(key)}
                      className="relative w-12 h-7 rounded-full transition-colors duration-200 shrink-0 cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                      style={{
                        backgroundColor: enabled
                          ? "var(--accent)"
                          : "var(--border-strong, rgba(148,163,184,0.35))",
                      }}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow-md transition-transform duration-200 ${
                          enabled ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Rodapé do modal */}
            <div
              className="pt-3.5 border-t flex items-center justify-between gap-3"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <button
                type="button"
                onClick={() => onChange(DEFAULT_FX_PREFERENCES)}
                className="text-xs font-semibold theme-text-muted hover:text-[var(--text-primary)] transition cursor-pointer"
              >
                Restaurar padrão
              </button>

              <button
                type="button"
                onClick={onClose}
                className="ui-btn theme-accent-bg"
              >
                Concluir
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}