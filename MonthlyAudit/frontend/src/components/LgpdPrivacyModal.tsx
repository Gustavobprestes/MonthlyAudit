import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  Cookie,
  FileCheck2,
  Lock,
  Mail,
  Server,
  ShieldCheck,
  X,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import {
  CURRENT_LGPD_TERMS_VERSION,
  LGPD_PRIVACY_CONTENT,
} from "../lib/lgpdContent";
import { modalBackdropVariants, modalPanelVariants } from "../lib/motion";

interface LgpdPrivacyModalProps {
  open: boolean;
  onClose: () => void;
  requireAcknowledgement?: boolean;
  userEmail?: string;
  onAcknowledged?: (acceptedAt: string) => void;
}

export function LgpdPrivacyModal({
  open,
  onClose,
  requireAcknowledgement = false,
  userEmail,
  onAcknowledged,
}: LgpdPrivacyModalProps) {
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const [checkedItems, setCheckedItems] = useState<boolean[]>(() =>
    LGPD_PRIVACY_CONTENT.internalTermsChecklist.map(() => false)
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCheckedItems(LGPD_PRIVACY_CONTENT.internalTermsChecklist.map(() => false));
    setErrorMsg(null);
  }, [open, requireAcknowledgement]);

  useEffect(() => {
    if (!open || requireAcknowledgement) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, requireAcknowledgement, onClose]);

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

  const handleCardPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mouse-x", `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty("--mouse-y", `${e.clientY - rect.top}px`);
  };

  const allChecked = checkedItems.every(Boolean);

  const handleConfirmAcknowledgement = async () => {
    if (!allChecked || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ terms_accepted_at: string }>(
        "/api/v1/lgpd/terms/accept",
        {
          method: "POST",
          body: JSON.stringify({
            terms_version: CURRENT_LGPD_TERMS_VERSION,
            acknowledged: true,
          }),
        }
      );
      onAcknowledged?.(res.terms_accepted_at || new Date().toISOString());
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Não foi possível registrar sua ciência agora. Tente novamente."
      );
    } finally {
      setSubmitting(false);
    }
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
          onClick={() => {
            if (!requireAcknowledgement) onClose();
          }}
          className="fixed inset-0 z-[130] bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
        >
          <style>{`
            .lgpd-grain-panel {
              position: relative;
              background-color: var(--bg-surface, #111622);
              background-image:
                radial-gradient(at 14% 12%, color-mix(in oklch, var(--accent, #ff5a1f) 14%, transparent) 0px, transparent 48%),
                radial-gradient(at 88% 18%, rgba(16, 185, 129, 0.11) 0px, transparent 46%),
                radial-gradient(at 50% 95%, rgba(56, 189, 248, 0.08) 0px, transparent 52%);
            }
            .lgpd-grain-panel::after {
              content: "";
              position: absolute;
              inset: 0;
              border-radius: inherit;
              pointer-events: none;
              opacity: 0.035;
              background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
            }
            .lgpd-spotlight-card {
              position: relative;
              overflow: hidden;
              transition: border-color 0.25s ease;
            }
            .lgpd-spotlight-card::before {
              content: "";
              position: absolute;
              inset: 0;
              pointer-events: none;
              opacity: 0;
              transition: opacity 0.3s ease;
              background: radial-gradient(
                360px circle at var(--mouse-x, 50%) var(--mouse-y, 50%),
                color-mix(in oklch, var(--accent, #ff5a1f) 12%, transparent),
                transparent 65%
              );
            }
            .lgpd-spotlight-card:hover::before {
              opacity: 1;
            }
          `}</style>

          <motion.div
            data-lenis-prevent
            variants={modalPanelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={LGPD_PRIVACY_CONTENT.title}
            className="lgpd-grain-panel w-full max-w-3xl rounded-[28px] border p-5 sm:p-7 shadow-2xl space-y-5"
            style={{
              borderColor: "var(--border-strong, rgba(255,255,255,0.16))",
            }}
          >
            {/* Cabeçalho editorial */}
            <div
              className="relative z-10 flex items-start justify-between gap-4 pb-4 border-b"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="space-y-1.5 min-w-0">
                <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full theme-pill text-[11px] font-mono theme-accent-text font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>
                    LGPD • Lei nº 13.709/2018 • Versão {LGPD_PRIVACY_CONTENT.version}
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black tracking-tight theme-text-primary">
                  {requireAcknowledgement
                    ? "Ciência de privacidade e uso interno"
                    : LGPD_PRIVACY_CONTENT.title}
                </h2>
                <p className="text-xs sm:text-sm theme-text-muted leading-relaxed">
                  {LGPD_PRIVACY_CONTENT.subtitle}
                </p>
              </div>

              {!requireAcknowledgement && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar aviso de privacidade"
                  className="w-9 h-9 rounded-xl theme-pill flex items-center justify-center theme-text-muted hover:text-[var(--text-primary)] transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Corpo rolável isolado */}
            <div
              ref={scrollAreaRef}
              data-lenis-prevent
              data-lenis-prevent-wheel
              className="relative z-10 space-y-4 max-h-[62vh] overflow-y-auto overscroll-contain pr-1.5"
            >
              {/* Bloco assimétrico 7/5: Controlador & Encarregado (DPO) */}
              <div className="grid md:grid-cols-12 gap-3.5">
                <article
                  onPointerMove={handleCardPointerMove}
                  className="lgpd-spotlight-card md:col-span-7 p-4 rounded-2xl border space-y-1.5"
                  style={{
                    backgroundColor: "var(--bg-elevated, #161c2a)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="text-xs font-bold theme-text-primary flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 theme-accent-text shrink-0" />
                    <span>Papel da Softlan TI no tratamento</span>
                  </div>
                  <p className="text-xs theme-text-muted leading-relaxed">
                    {LGPD_PRIVACY_CONTENT.controller.summary}
                  </p>
                </article>

                <article
                  onPointerMove={handleCardPointerMove}
                  className="lgpd-spotlight-card md:col-span-5 p-4 rounded-2xl border flex flex-col justify-between gap-2"
                  style={{
                    backgroundColor: "var(--bg-elevated, #161c2a)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="text-xs font-bold theme-text-primary flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>Canal do encarregado (DPO)</span>
                  </div>
                  <p className="text-xs theme-text-muted leading-relaxed">
                    Solicitações de acesso, correção ou eliminação de dados:
                  </p>
                  <a
                    href={`mailto:${LGPD_PRIVACY_CONTENT.controller.dpoEmail}`}
                    className="text-xs font-mono font-semibold theme-accent-text hover:underline break-all"
                  >
                    {LGPD_PRIVACY_CONTENT.controller.dpoEmail}
                  </a>
                </article>
              </div>

              {/* Bases legais e dados tratados */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider theme-text-muted">
                  Finalidades, bases legais e dados tratados
                </h3>
                <div className="grid md:grid-cols-2 gap-3">
                  {LGPD_PRIVACY_CONTENT.legalBases.map((item) => (
                    <article
                      key={item.id}
                      onPointerMove={handleCardPointerMove}
                      className="lgpd-spotlight-card p-4 rounded-2xl border space-y-2"
                      style={{
                        backgroundColor: "var(--bg-elevated, #161c2a)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="text-xs font-bold theme-text-primary">
                        {item.audience}
                      </div>
                      <p className="text-xs theme-text-muted leading-relaxed">
                        <strong className="theme-text-primary">Finalidade:</strong> {item.purpose}
                      </p>
                      <p className="text-xs theme-text-muted leading-relaxed">
                        <strong className="theme-text-primary">Base legal:</strong>{" "}
                        {item.legalBasis}
                      </p>
                      <p className="text-[11px] theme-text-muted leading-relaxed">
                        <strong className="theme-text-primary">Dados:</strong>{" "}
                        {item.collectedData}
                      </p>
                    </article>
                  ))}
                </div>
              </div>

              {/* Operadores e salvaguardas técnicas */}
              <div
                className="p-4 rounded-2xl border space-y-2.5"
                style={{
                  backgroundColor: "var(--bg-elevated, #161c2a)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="text-xs font-bold theme-text-primary flex items-center gap-2">
                  <Server className="w-3.5 h-3.5 theme-accent-text shrink-0" />
                  <span>Serviços integrados e salvaguardas de segurança</span>
                </div>
                <div className="space-y-2">
                  {LGPD_PRIVACY_CONTENT.operators.map((op) => (
                    <div
                      key={op.name}
                      className="text-xs theme-text-muted leading-relaxed border-l-2 pl-3"
                      style={{ borderColor: "var(--accent)" }}
                    >
                      <strong className="theme-text-primary">{op.name}:</strong> {op.role}{" "}
                      <span className="opacity-85">({op.securityControl})</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Cookies e Retenção */}
              <div className="grid md:grid-cols-2 gap-3">
                <div
                  className="p-4 rounded-2xl border space-y-1.5"
                  style={{
                    backgroundColor: "var(--bg-elevated, #161c2a)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="text-xs font-bold theme-text-primary flex items-center gap-2">
                    <Cookie className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>{LGPD_PRIVACY_CONTENT.cookiesNotice.title}</span>
                  </div>
                  <p className="text-xs theme-text-muted leading-relaxed">
                    {LGPD_PRIVACY_CONTENT.cookiesNotice.body}
                  </p>
                </div>

                <div
                  className="p-4 rounded-2xl border space-y-1.5"
                  style={{
                    backgroundColor: "var(--bg-elevated, #161c2a)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="text-xs font-bold theme-text-primary flex items-center gap-2">
                    <FileCheck2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>{LGPD_PRIVACY_CONTENT.retentionPolicy.title}</span>
                  </div>
                  <p className="text-xs theme-text-muted leading-relaxed">
                    {LGPD_PRIVACY_CONTENT.retentionPolicy.body}
                  </p>
                </div>
              </div>

              {/* Checklist de ciência interna (obrigatório no 1º acesso) */}
              {requireAcknowledgement && (
                <div
                  className="p-4 rounded-2xl border space-y-3"
                  style={{
                    backgroundColor:
                      "color-mix(in oklch, var(--accent) 8%, var(--bg-elevated, #161c2a))",
                    borderColor: "color-mix(in oklch, var(--accent) 42%, var(--border-subtle))",
                  }}
                >
                  <div className="text-xs font-bold theme-text-primary">
                    Compromisso de sigilo e uso responsável
                    {userEmail ? ` (${userEmail})` : ""}
                  </div>
                  <div className="space-y-2">
                    {LGPD_PRIVACY_CONTENT.internalTermsChecklist.map((rule, idx) => (
                      <label
                        key={idx}
                        className="flex items-start gap-2.5 text-xs theme-text-primary leading-relaxed cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          checked={checkedItems[idx] || false}
                          onChange={(e) => {
                            const next = [...checkedItems];
                            next[idx] = e.target.checked;
                            setCheckedItems(next);
                          }}
                          className="mt-0.5 w-4 h-4 accent-[var(--accent)] rounded cursor-pointer shrink-0"
                        />
                        <span>{rule}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-500/15 border border-red-500/45 text-xs text-red-400"
                >
                  {errorMsg}
                </div>
              )}
            </div>

            {/* Rodapé */}
            <div
              className="relative z-10 pt-4 border-t flex flex-wrap items-center justify-between gap-3"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <span className="text-[11px] font-mono theme-text-muted">
                Atualizado em {LGPD_PRIVACY_CONTENT.lastUpdated}
              </span>

              {requireAcknowledgement ? (
                <button
                  type="button"
                  disabled={!allChecked || submitting}
                  onClick={handleConfirmAcknowledgement}
                  className="ui-btn theme-accent-bg disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {submitting
                    ? "Registrando ciência..."
                    : "Confirmar ciência e continuar"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="ui-btn theme-accent-bg"
                >
                  Fechar aviso
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}