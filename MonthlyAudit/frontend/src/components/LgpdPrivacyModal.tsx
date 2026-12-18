import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  ExternalLink,
  Mail,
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

const TOC_SECTIONS = [
  { id: "lgpd-resumo", label: "Em poucas palavras" },
  { id: "lgpd-papeis", label: "1. Escopo e papéis" },
  { id: "lgpd-matriz", label: "2. Dados e bases legais" },
  { id: "lgpd-operadores", label: "3. Operadores e terceiros" },
  { id: "lgpd-seguranca", label: "4. Segurança da informação" },
  { id: "lgpd-retencao", label: "5. Retenção e cookies" },
  { id: "lgpd-direitos", label: "6. Direitos dos titulares" },
  { id: "lgpd-dpo", label: "7. Encarregado (DPO)" },
] as const;

export function LgpdPrivacyModal({
  open,
  onClose,
  requireAcknowledgement = false,
  userEmail,
  onAcknowledged,
}: LgpdPrivacyModalProps) {
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const [activeSection, setActiveSection] = useState<string>(TOC_SECTIONS[0].id);
  const [checkedItems, setCheckedItems] = useState<boolean[]>(() =>
    LGPD_PRIVACY_CONTENT.internalTermsChecklist.map(() => false)
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setActiveSection(TOC_SECTIONS[0].id);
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

    const handleScrollSpy = () => {
      const containerTop = el.getBoundingClientRect().top;
      let currentId: string = TOC_SECTIONS[0].id;
      for (const sec of TOC_SECTIONS) {
        const node = el.querySelector<HTMLElement>(`#${sec.id}`);
        if (node) {
          const offset = node.getBoundingClientRect().top - containerTop;
          if (offset <= 48) {
            currentId = sec.id;
          }
        }
      }
      setActiveSection(currentId);
    };

    el.addEventListener("wheel", stopNativeWheel, { passive: true });
    el.addEventListener("scroll", handleScrollSpy, { passive: true });
    return () => {
      el.removeEventListener("wheel", stopNativeWheel);
      el.removeEventListener("scroll", handleScrollSpy);
    };
  }, [open]);

  const scrollToSection = (sectionId: string) => {
    setActiveSection(sectionId);
    const container = scrollAreaRef.current;
    const target = container?.querySelector<HTMLElement>(`#${sectionId}`);
    if (container && target) {
      const topPos = target.offsetTop - 12;
      container.scrollTo({ top: Math.max(0, topPos), behavior: "smooth" });
    }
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
          className="fixed inset-0 z-[130] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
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
            aria-label={LGPD_PRIVACY_CONTENT.title}
            className="w-full max-w-4xl rounded-2xl border shadow-2xl flex flex-col max-h-[90vh] overflow-hidden"
            style={{
              backgroundColor: "var(--bg-surface-strong, var(--bg-surface, #111622))",
              borderColor: "var(--border-strong, rgba(255,255,255,0.16))",
              color: "var(--text-primary)",
            }}
          >
            {/* Cabeçalho Institucional Limpo */}
            <header
              className="px-5 sm:px-7 py-4 sm:py-5 border-b flex items-start justify-between gap-4 shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono theme-text-muted">
                  <span className="inline-flex items-center gap-1.5 text-emerald-500 font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    Lei nº 13.709/2018 (LGPD)
                  </span>
                  <span>•</span>
                  <span>Versão {LGPD_PRIVACY_CONTENT.version}</span>
                  <span>•</span>
                  <span>Vigência: {LGPD_PRIVACY_CONTENT.lastUpdated}</span>
                </div>

                <h2 className="text-lg sm:text-xl font-bold tracking-tight theme-text-primary">
                  {requireAcknowledgement
                    ? "Termo de Ciência e Aviso de Privacidade"
                    : LGPD_PRIVACY_CONTENT.title}
                </h2>
                <p className="text-xs theme-text-muted leading-relaxed max-w-2xl">
                  {LGPD_PRIVACY_CONTENT.subtitle}
                </p>
              </div>

              {!requireAcknowledgement && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar aviso de privacidade"
                  className="w-8 h-8 rounded-lg border flex items-center justify-center theme-text-muted hover:text-[var(--text-primary)] transition cursor-pointer shrink-0"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </header>

            {/* Corpo em Duas Colunas: Sumário Navegável + Documento Contínuo */}
            <div className="flex-1 min-h-0 grid md:grid-cols-12">
              {/* Sumário Lateral (Desktop) */}
              <nav
                aria-label="Sumário do aviso de privacidade"
                className="hidden md:flex md:col-span-4 lg:col-span-3 flex-col justify-between p-4 border-r overflow-y-auto"
                style={{
                  backgroundColor: "color-mix(in oklch, var(--bg-elevated) 55%, transparent)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="space-y-1">
                  <div className="px-2.5 pb-2 text-[10px] font-mono uppercase tracking-wider theme-text-muted">
                    Índice do Documento
                  </div>
                  {TOC_SECTIONS.map((sec) => {
                    const isActive = activeSection === sec.id;
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => scrollToSection(sec.id)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer flex items-center gap-2 ${
                          isActive
                            ? "font-bold theme-accent-text"
                            : "theme-text-muted hover:text-[var(--text-primary)]"
                        }`}
                        style={{
                          backgroundColor: isActive
                            ? "color-mix(in oklch, var(--accent) 12%, transparent)"
                            : "transparent",
                        }}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            isActive ? "bg-[var(--accent)]" : "bg-current opacity-30"
                          }`}
                        />
                        <span className="truncate">{sec.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div
                  className="pt-3 mt-4 border-t text-[11px] theme-text-muted space-y-1 px-2"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="font-semibold theme-text-primary">Canal do Encarregado</div>
                  <a
                    href={`mailto:${LGPD_PRIVACY_CONTENT.controller.dpoEmail}`}
                    className="inline-flex items-center gap-1 font-mono theme-accent-text hover:underline break-all"
                  >
                    <span>{LGPD_PRIVACY_CONTENT.controller.dpoEmail}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                </div>
              </nav>

              {/* Documento Corrido (Camada 1 + Camada 2) */}
              <div
                ref={scrollAreaRef}
                data-lenis-prevent
                data-lenis-prevent-wheel
                className="md:col-span-8 lg:col-span-9 relative overflow-y-auto overscroll-contain px-5 sm:px-7 py-5 space-y-7 text-xs sm:text-[13px] leading-[1.65]"
              >
                {/* CAMADA 1: Quadro-Resumo em Linguagem Simples */}
                <section id="lgpd-resumo" className="space-y-3 scroll-mt-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-mono uppercase tracking-wider theme-accent-text font-bold">
                      Camada 1 • Em poucas palavras
                    </h3>
                  </div>

                  <div
                    className="rounded-xl border divide-y"
                    style={{
                      backgroundColor: "color-mix(in oklch, var(--bg-elevated) 50%, transparent)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {LGPD_PRIVACY_CONTENT.quickSummary.map((row) => (
                      <div
                        key={row.label}
                        className="p-3 sm:px-4 grid sm:grid-cols-12 gap-1 sm:gap-4"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <div className="sm:col-span-4 font-semibold theme-text-primary">
                          {row.label}
                        </div>
                        <div className="sm:col-span-8 theme-text-secondary leading-relaxed">
                          {row.value}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* CAMADA 2: Texto Integral Estruturado */}
                <section
                  id="lgpd-papeis"
                  className="pt-5 border-t space-y-2.5 scroll-mt-4"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <h3 className="text-sm sm:text-base font-bold theme-text-primary">
                    1. Escopo e Papéis no Tratamento (Controladora e Operadora)
                  </h3>
                  <p className="theme-text-secondary">
                    Este Aviso de Privacidade aplica-se ao uso do{" "}
                    <strong className="theme-text-primary">
                      Portal de Auditoria Mensal da Softlan TI
                    </strong>
                    , plataforma corporativa destinada à consolidação de indicadores técnicos,
                    emissão de laudos executivos em PDF e entrega auditável aos clientes.
                  </p>
                  <p className="theme-text-secondary">
                    {LGPD_PRIVACY_CONTENT.controller.summary}
                  </p>
                </section>

                <section
                  id="lgpd-matriz"
                  className="pt-5 border-t space-y-3 scroll-mt-4"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <h3 className="text-sm sm:text-base font-bold theme-text-primary">
                    2. Categorias de Dados, Finalidades e Bases Legais (Art. 7º)
                  </h3>
                  <p className="theme-text-secondary">
                    Todo tratamento realizado no sistema está amparado em hipótese legal específica
                    da Lei Geral de Proteção de Dados, conforme a matriz abaixo:
                  </p>

                  <div
                    className="overflow-x-auto rounded-xl border"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr
                          className="border-b"
                          style={{
                            backgroundColor: "var(--bg-elevated)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <th className="py-2.5 px-3 font-bold theme-text-primary">
                            Categoria / Público
                          </th>
                          <th className="py-2.5 px-3 font-bold theme-text-primary">
                            Dados Tratados
                          </th>
                          <th className="py-2.5 px-3 font-bold theme-text-primary">
                            Finalidade &amp; Base Legal
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                        {LGPD_PRIVACY_CONTENT.legalBases.map((item) => (
                          <tr key={item.id} style={{ borderColor: "var(--border-subtle)" }}>
                            <td className="py-3 px-3 align-top font-semibold theme-text-primary w-[28%]">
                              {item.audience}
                            </td>
                            <td className="py-3 px-3 align-top theme-text-secondary w-[34%]">
                              {item.collectedData}
                            </td>
                            <td className="py-3 px-3 align-top theme-text-secondary space-y-1 w-[38%]">
                              <div>{item.purpose}</div>
                              <div className="text-[11px] font-medium theme-accent-text">
                                {item.legalBasis}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section
                  id="lgpd-operadores"
                  className="pt-5 border-t space-y-3 scroll-mt-4"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <h3 className="text-sm sm:text-base font-bold theme-text-primary">
                    3. Compartilhamento com Operadores e Subprocessadores
                  </h3>
                  <p className="theme-text-secondary">
                    A Softlan TI não comercializa nem compartilha dados pessoais com terceiros para
                    fins publicitários. O intercâmbio de informações ocorre estritamente com os
                    provedores técnicos indispensáveis à execução dos serviços:
                  </p>
                  <ul className="space-y-2.5 pl-4 list-disc theme-text-secondary">
                    {LGPD_PRIVACY_CONTENT.operators.map((op) => (
                      <li key={op.name}>
                        <strong className="theme-text-primary">{op.name}:</strong> {op.role}{" "}
                        <span className="theme-text-muted">({op.securityControl})</span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section
                  id="lgpd-seguranca"
                  className="pt-5 border-t space-y-2.5 scroll-mt-4"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <h3 className="text-sm sm:text-base font-bold theme-text-primary">
                    4. Medidas Técnicas e Administrativas de Segurança (Art. 46)
                  </h3>
                  <p className="theme-text-secondary">
                    Adotamos controles técnicos de proteção contra acessos não autorizados,
                    vazamentos e alterações indevidas:
                  </p>
                  <ul className="space-y-1.5 pl-4 list-disc theme-text-secondary">
                    {LGPD_PRIVACY_CONTENT.securitySafeguards.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </section>

                <section
                  id="lgpd-retencao"
                  className="pt-5 border-t space-y-2.5 scroll-mt-4"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <h3 className="text-sm sm:text-base font-bold theme-text-primary">
                    5. Retenção, Descarte Seguro e Política de Cookies
                  </h3>
                  <p className="theme-text-secondary">
                    <strong className="theme-text-primary">
                      {LGPD_PRIVACY_CONTENT.retentionPolicy.title}:
                    </strong>{" "}
                    {LGPD_PRIVACY_CONTENT.retentionPolicy.body}
                  </p>
                  <p className="theme-text-secondary">
                    <strong className="theme-text-primary">
                      {LGPD_PRIVACY_CONTENT.cookiesNotice.title}:
                    </strong>{" "}
                    {LGPD_PRIVACY_CONTENT.cookiesNotice.body}
                  </p>
                </section>

                <section
                  id="lgpd-direitos"
                  className="pt-5 border-t space-y-2.5 scroll-mt-4"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <h3 className="text-sm sm:text-base font-bold theme-text-primary">
                    6. Direitos dos Titulares de Dados (Art. 18 da LGPD)
                  </h3>
                  <p className="theme-text-secondary">
                    Os titulares de dados pessoais podem exercer a qualquer momento seus direitos
                    previstos na legislação, diretamente junto à administração do sistema ou pelo
                    canal do Encarregado:
                  </p>
                  <ul className="space-y-1.5 pl-4 list-disc theme-text-secondary">
                    {LGPD_PRIVACY_CONTENT.holderRights.map((right) => (
                      <li key={right}>{right}</li>
                    ))}
                  </ul>
                </section>

                <section
                  id="lgpd-dpo"
                  className="pt-5 border-t space-y-2 scroll-mt-4"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <h3 className="text-sm sm:text-base font-bold theme-text-primary">
                    7. Encarregado pelo Tratamento de Dados (DPO) e Atualizações
                  </h3>
                  <p className="theme-text-secondary">
                    Para esclarecimentos, solicitações de portabilidade, anonimização ou
                    comunicações relacionadas à privacidade e proteção de dados, entre em contato
                    com o Encarregado da Softlan TI:
                  </p>
                  <p className="font-mono text-xs">
                    <a
                      href={`mailto:${LGPD_PRIVACY_CONTENT.controller.dpoEmail}`}
                      className="inline-flex items-center gap-1.5 font-semibold theme-accent-text hover:underline"
                    >
                      <Mail className="w-3.5 h-3.5 shrink-0" />
                      <span>{LGPD_PRIVACY_CONTENT.controller.dpoEmail}</span>
                    </a>
                  </p>
                </section>
              </div>
            </div>

            {/* CAMADA 3: Termo de Ciência Interna (Ancorado na base quando obrigatório) */}
            {requireAcknowledgement && (
              <div
                className="px-5 sm:px-7 py-3.5 border-t space-y-2.5 shrink-0"
                style={{
                  backgroundColor:
                    "color-mix(in oklch, var(--accent) 7%, var(--bg-elevated, #161c2a))",
                  borderColor: "color-mix(in oklch, var(--accent) 35%, var(--border-subtle))",
                }}
              >
                <div className="text-xs font-bold theme-text-primary">
                  Declaração de Ciência e Sigilo Interno
                  {userEmail ? ` — ${userEmail}` : ""}
                </div>
                <div className="space-y-1.5">
                  {LGPD_PRIVACY_CONTENT.internalTermsChecklist.map((rule, idx) => (
                    <label
                      key={idx}
                      className="flex items-start gap-2.5 text-xs theme-text-primary leading-snug cursor-pointer select-none"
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

                {errorMsg && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-lg bg-red-500/15 border border-red-500/45 text-xs text-red-400"
                  >
                    {errorMsg}
                  </div>
                )}
              </div>
            )}

            {/* Rodapé de Ação */}
            <footer
              className="px-5 sm:px-7 py-3.5 border-t flex flex-wrap items-center justify-between gap-3 shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <span className="text-[11px] font-mono theme-text-muted">
                {LGPD_PRIVACY_CONTENT.controller.name} • {LGPD_PRIVACY_CONTENT.version}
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
                    : "Confirmar ciência e acessar o portal"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="ui-btn theme-accent-bg"
                >
                  Entendi e fechar
                </button>
              )}
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}