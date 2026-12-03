import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Database,
  FileCheck2,
  FileText,
  Headphones,
  History,
  Layers,
  Mail,
  Phone,
  Scale,
  Server,
  ShieldCheck,
} from "lucide-react";
import { useMouseParallax } from "../../../hooks/useMouseParallax";
import { pageTransitionVariants } from "../../../lib/motion";

gsap.registerPlugin(ScrollTrigger);

interface HomeTabProps {
  userName: string;
  clientsCount: number;
  historyCount: number;
  templatesCount: number;
  isAdmin: boolean;
  onNavigate: (tab: "audit" | "schedules" | "history" | "admin") => void;
}

type ShowcaseStepKey = "01" | "02" | "03";

const SERVICES = [
  {
    span: "md:col-span-7",
    tag: "GESTÃO COMPLETA",
    title: "Softlan TI Business",
    description:
      "Consultoria, documentação de ambiente, monitoramento contínuo e relatórios executivos de chamados com equipe dedicada.",
    icon: Building2,
  },
  {
    span: "md:col-span-5",
    tag: "SERVENTIAS EXTRAJUDICIAIS",
    title: "Conformidade CNJ",
    description:
      "Acompanhamento de provimentos, cronograma de adequação, Plantão do Óbito e trilhas auditáveis para cartórios.",
    icon: Scale,
  },
  {
    span: "md:col-span-5",
    tag: "PROTEÇÃO ATIVA",
    title: "Bitdefender & Segurança",
    description:
      "Proteção de estações em tempo real, controle de ameaças, bloqueios e gestão centralizada de licenças Bitdefender.",
    icon: ShieldCheck,
  },
  {
    span: "md:col-span-7",
    tag: "INFRAESTRUTURA",
    title: "Redes, Servidores & Backblaze",
    description:
      "Firewall, VPN, servidores e rotinas de backup auditadas em camadas locais, réplicas e nuvem Backblaze.",
    icon: Server,
  },
  {
    span: "md:col-span-6",
    tag: "SUPORTE ESTRUTURADO",
    title: "GLPI Agent & Help Desk",
    description:
      "Atendimento remoto e presencial com controle de prazos SLA, inventário completo de hardware e histórico unificado.",
    icon: Headphones,
  },
  {
    span: "md:col-span-6",
    tag: "GOVERNANÇA EXECUTIVA",
    title: "Dossiês PDF & Envios Gmail",
    description:
      "Geração de relatórios mensais assinados em SHA-256, arquivo imutável e agendamento automático por perfil.",
    icon: FileCheck2,
  },
];

const SHOWCASE_STEPS: Record<
  ShowcaseStepKey,
  {
    badge: string;
    title: string;
    description: string;
    status: string;
    highlights: string[];
    log: string;
    activeLayer: "bp-layer-01" | "bp-layer-02" | "bp-layer-03";
  }
> = {
  "01": {
    badge: "CAMADA 01",
    title: "Bitdefender",
    description:
      "Camada superior de defesa ativa sobre cada estação e servidor, isolando ameaças e consolidando o licenciamento.",
    status: "BITDEFENDER",
    highlights: [
      "Proteção em tempo real para estações e servidores",
      "Registro de bloqueios e eventos interceptados na competência",
      "Controle de vigência e licenças ativas por cliente",
    ],
    log: "[TELEMETRIA] Proteção Bitdefender integrada ao estúdio de auditoria",
    activeLayer: "bp-layer-01",
  },
  "02": {
    badge: "CAMADA 02",
    title: "GLPI Agent para Monitoramento",
    description:
      "Inventário automatizado de hardware, sistema operacional e controle de chamados com SLA acompanhado pelo GLPI.",
    status: "GLPI AGENT",
    highlights: [
      "Coleta automática de CPU, memória RAM, vídeo e sistema operacional",
      "Cruzamento direto entre estações do GLPI e proteção Bitdefender",
      "Acompanhamento de chamados, Provimento CNJ e Plantão do Óbito",
    ],
    log: "[TELEMETRIA] Inventário de hardware e chamados consolidados via GLPI Agent",
    activeLayer: "bp-layer-02",
  },
  "03": {
    badge: "CAMADA 03",
    title: "Backblaze",
    description:
      "Rotinas de cópia de segurança em nuvem Backblaze e volumes locais auditados diariamente com dossiê PDF assinado.",
    status: "BACKBLAZE",
    highlights: [
      "Monitoramento contínuo das camadas locais, réplicas e nuvem Backblaze",
      "Verificação de ocupação de discos e armazenamento",
      "Arquivamento imutável em PDF assinado com hash SHA-256",
    ],
    log: "[TELEMETRIA] Rotinas Backblaze verificadas e prontas para o relatório mensal",
    activeLayer: "bp-layer-03",
  },
};

export function HomeTab({
  userName,
  clientsCount,
  historyCount,
  templatesCount,
  isAdmin,
  onNavigate,
}: HomeTabProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const diagramRef = useRef<HTMLDivElement>(null);
  useMouseParallax(diagramRef, { strength: 8 });

  const [activeStep, setActiveStep] = useState<ShowcaseStepKey>("01");
  const [explodedManual, setExplodedManual] = useState(false);

  const firstName = userName.split(" ")[0];
  const currentStep = SHOWCASE_STEPS[activeStep];

  useEffect(() => {
    if (!containerRef.current) return;

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const ctx = gsap.context(() => {
        const heroTl = gsap.timeline({ defaults: { ease: "power3.out", force3D: true } });

        heroTl
          .fromTo(
            ".home-hero-fade",
            { opacity: 0, y: 18 },
            { opacity: 1, y: 0, duration: 0.55, stagger: 0.08 }
          )
          .fromTo(
            ".home-hero-title-mask",
            { clipPath: "inset(0% 0% 100% 0%)", y: 20 },
            { clipPath: "inset(0% 0% 0% 0%)", y: 0, duration: 0.7, stagger: 0.08 },
            "-=0.4"
          );

        const revealCards = containerRef.current?.querySelectorAll(".home-reveal");
        if (revealCards && revealCards.length > 0) {
          gsap.set(revealCards, { opacity: 0, y: 24, force3D: true });
          ScrollTrigger.batch(revealCards, {
            start: "top 90%",
            once: true,
            onEnter: (batch) => {
              gsap.to(batch, {
                opacity: 1,
                y: 0,
                duration: 0.55,
                stagger: 0.06,
                ease: "power3.out",
                force3D: true,
                overwrite: true,
              });
            },
          });
        }
      }, containerRef);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  return (
    <motion.div
      ref={containerRef}
      key="tab-home"
      variants={pageTransitionVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="space-y-8 w-full overflow-x-clip"
    >
      {/* 1. HERO SOFTLAN TI + ARQUITETURA EM CAMADAS */}
      <section className="squircle-card relative overflow-hidden p-6 sm:p-9 lg:p-11">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center relative z-10">
          <div className="lg:col-span-6 space-y-5">
            <div className="home-hero-fade inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full theme-pill text-[11px] font-mono uppercase tracking-wider">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Softlan TI • Engenharia, Segurança &amp; Governança</span>
            </div>

            <div className="space-y-2">
              <h1
                className="home-hero-title-mask font-black tracking-tight leading-[1.06]"
                style={{ fontSize: "clamp(2rem, 1.35rem + 2.3vw, 3.4rem)" }}
              >
                Auditoria técnica de{" "}
                <span className="theme-accent-text">precisão executiva.</span>
              </h1>
              <p className="home-hero-title-mask text-base sm:text-lg font-semibold theme-text-muted">
                Plataforma interna da Softlan TI para empresas e cartórios.
              </p>
            </div>

            <p className="home-hero-fade text-sm sm:text-base theme-text-muted max-w-[60ch] leading-relaxed">
              Olá, <strong className="theme-text-primary">{firstName}</strong>. Consolide
              monitoramento via GLPI Agent, proteção Bitdefender e backups Backblaze em dossiês PDF
              oficiais com envio integrado pelo Gmail.
            </p>

            <div className="home-hero-fade flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate("audit")}
                className="ui-btn theme-accent-bg shadow-lg"
              >
                <FileText className="w-4 h-4" />
                Abrir Estúdio de Auditoria
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate("schedules")}
                className="ui-btn ui-btn-secondary"
              >
                <Mail className="w-4 h-4 theme-accent-text" />
                Agendamentos Gmail
              </button>

              <button
                type="button"
                onClick={() => onNavigate("history")}
                className="ui-btn ui-btn-secondary"
              >
                <History className="w-4 h-4 theme-accent-text" />
                Histórico ({historyCount})
              </button>
            </div>

            {/* Indicadores reais da base */}
            <div
              className="home-hero-fade pt-4 border-t grid grid-cols-3 gap-3 max-w-md"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div>
                <div className="text-xl font-black tabular-nums-strict theme-accent-text">
                  {clientsCount}
                </div>
                <div className="text-[10px] font-mono uppercase theme-text-muted">Clientes</div>
              </div>
              <div>
                <div className="text-xl font-black tabular-nums-strict">{historyCount}</div>
                <div className="text-[10px] font-mono uppercase theme-text-muted">PDFs Salvos</div>
              </div>
              <div>
                <div className="text-xl font-black tabular-nums-strict text-emerald-500">
                  {templatesCount}
                </div>
                <div className="text-[10px] font-mono uppercase theme-text-muted">Modelos</div>
              </div>
            </div>
          </div>

          {/* Diagrama em Camadas (Bitdefender, GLPI Agent, Backblaze) */}
          <div className="lg:col-span-6 home-hero-fade">
            <div
              className="rounded-3xl theme-pill p-5 sm:p-6 space-y-4 border"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <header
                className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-widest theme-accent-text font-bold">
                    Arquitetura Monitorada
                  </span>
                  <div className="text-sm font-bold mt-0.5">
                    Bitdefender • GLPI Agent • Backblaze
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setExplodedManual((prev) => !prev)}
                  className="ui-btn ui-btn-sm ui-btn-secondary"
                >
                  <Layers className="w-3.5 h-3.5 theme-accent-text" />
                  {explodedManual ? "Montar Camadas" : "Expandir Camadas"}
                </button>
              </header>

              <div
                className="relative rounded-2xl bg-black/25 border p-2.5 overflow-hidden"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div ref={diagramRef} className="will-change-transform">
                  <svg
                    viewBox="0 0 560 360"
                    className="w-full h-auto"
                    role="img"
                    aria-label="Arquitetura em camadas Softlan TI: Bitdefender, GLPI Agent para monitoramento e Backblaze"
                  >
                    <g opacity="0.2">
                      <path
                        d="M80 305 L280 205 L480 305 L280 405 Z"
                        fill="none"
                        stroke="#38BDF8"
                        strokeWidth="0.6"
                        strokeDasharray="3 3"
                      />
                      <line
                        x1="280"
                        y1="16"
                        x2="280"
                        y2="345"
                        stroke="#38BDF8"
                        strokeWidth="0.6"
                        strokeDasharray="4 4"
                      />
                    </g>

                    {/* CAMADA BASE: BACKBLAZE */}
                    <g
                      className="transition-transform duration-500"
                      style={{ transform: explodedManual ? "translateY(14px)" : "translateY(0px)" }}
                    >
                      <polygon
                        points="280,255 388,305 280,350 172,305"
                        fill="#0E172E"
                        stroke="#38BDF8"
                        strokeWidth="1"
                      />
                      <polygon
                        points="280,263 372,305 280,342 188,305"
                        fill="#141B2D"
                        stroke="#FF5A1F"
                        strokeWidth="1"
                        strokeOpacity="0.8"
                      />
                      <circle cx="330" cy="305" r="3" fill="#10B981" />
                    </g>

                    {/* CAMADA INTERMEDIÁRIA: GLPI AGENT PARA MONITORAMENTO */}
                    <g
                      className="transition-transform duration-500"
                      style={{ transform: explodedManual ? "translateY(2px)" : "translateY(0px)" }}
                    >
                      <polygon
                        points="280,175 402,232 280,288 158,232"
                        fill="#111A33"
                        stroke="#38BDF8"
                        strokeWidth="1"
                      />
                      <polyline
                        points="210,232 248,250 280,235 315,252 355,232"
                        fill="none"
                        stroke="#FF5A1F"
                        strokeWidth="1.3"
                      />
                      <polygon
                        points="280,140 335,166 280,192 225,166"
                        fill="#181F32"
                        stroke="#38BDF8"
                        strokeWidth="1"
                      />
                      <polygon
                        points="280,154 302,164 280,174 258,164"
                        fill="#FF5A1F"
                        fillOpacity="0.25"
                        stroke="#FF5A1F"
                        strokeWidth="1.2"
                      />
                      <circle cx="280" cy="164" r="3.5" fill="#10B981" />
                    </g>

                    {/* CAMADA SUPERIOR: BITDEFENDER */}
                    <g
                      className="transition-transform duration-500"
                      style={{ transform: explodedManual ? "translateY(-16px)" : "translateY(0px)" }}
                    >
                      <polygon
                        points="280,82 390,130 280,178 170,130"
                        fill="#38BDF8"
                        fillOpacity="0.1"
                        stroke="#38BDF8"
                        strokeWidth="1"
                      />
                      <path
                        d="M 205 94 C 205 42, 355 42, 355 94 C 355 114, 315 126, 280 126 C 245 126, 205 114, 205 94 Z"
                        fill="#10B981"
                        fillOpacity="0.16"
                        stroke="#10B981"
                        strokeWidth="1.1"
                      />
                      <polygon
                        points="280,56 294,63 294,78 280,88 266,78 266,63"
                        fill="#10B981"
                        fillOpacity="0.22"
                        stroke="#10B981"
                        strokeWidth="1.2"
                      />
                    </g>

                    {/* RÓTULOS DE CAMADA */}
                    <g
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      fontSize="10.5"
                      fontWeight="600"
                    >
                      <polyline
                        points="348,72 400,46 436,46"
                        fill="none"
                        stroke="#10B981"
                        strokeWidth="1"
                      />
                      <circle cx="348" cy="72" r="2.5" fill="#10B981" />
                      <text x="442" y="49" fill="#10B981">
                        BITDEFENDER
                      </text>

                      <polyline
                        points="226,164 156,136 122,136"
                        fill="none"
                        stroke="#38BDF8"
                        strokeWidth="1"
                      />
                      <circle cx="226" cy="164" r="2.5" fill="#38BDF8" />
                      <text x="16" y="139" fill="#38BDF8">
                        GLPI AGENT
                      </text>

                      <polyline
                        points="384,304 426,282 446,282"
                        fill="none"
                        stroke="#FF5A1F"
                        strokeWidth="1"
                      />
                      <circle cx="384" cy="304" r="2.5" fill="#FF5A1F" />
                      <text x="452" y="285" fill="#FF8B66">
                        BACKBLAZE
                      </text>
                    </g>
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. BENTO GRID DE SOLUÇÕES SOFTLAN TI */}
      <section className="space-y-4">
        <div className="home-reveal flex flex-wrap items-end justify-between gap-4 px-1">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-widest theme-accent-text font-bold">
              Portfólio Softlan TI
            </span>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight mt-0.5">
              Pilares de Tecnologia, Segurança &amp; Continuidade
            </h2>
          </div>
          <a
            href="https://softlanti.com.br/"
            target="_blank"
            rel="noreferrer"
            className="text-xs font-bold theme-accent-text hover:underline inline-flex items-center gap-1.5"
          >
            Visitar softlanti.com.br
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
          {SERVICES.map((srv) => {
            const IconComp = srv.icon;
            return (
              <article
                key={srv.title}
                className={`home-reveal squircle-card interactive-card ${srv.span} p-6 flex flex-col justify-between gap-4`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[10px] font-mono uppercase tracking-widest theme-text-muted">
                    {srv.tag}
                  </span>
                  <div className="w-10 h-10 rounded-2xl theme-pill flex items-center justify-center shrink-0">
                    <IconComp className="w-5 h-5 theme-accent-text" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-bold">{srv.title}</h3>
                  <p className="text-xs sm:text-sm theme-text-muted leading-relaxed">
                    {srv.description}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. BLUEPRINT INTERATIVO (01 BITDEFENDER, 02 GLPI AGENT, 03 BACKBLAZE) */}
      <section className="space-y-5">
        <div className="home-reveal px-1">
          <span className="text-[11px] font-mono uppercase tracking-widest theme-accent-text font-bold">
            Arquitetura de Auditoria
          </span>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight mt-0.5">
            Camadas Integradas da Plataforma
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div
            role="tablist"
            aria-label="Camadas da arquitetura Softlan TI"
            className="home-reveal lg:col-span-5 squircle-card p-3 divide-y"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {(["01", "02", "03"] as ShowcaseStepKey[]).map((key) => {
              const step = SHOWCASE_STEPS[key];
              const selected = activeStep === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveStep(key)}
                  className={`w-full text-left p-4 rounded-2xl flex items-start gap-3.5 transition-colors cursor-pointer ${
                    selected ? "bg-[var(--bg-hover)]" : "opacity-75 hover:opacity-100"
                  }`}
                >
                  <span
                    className={`font-mono text-base font-black tabular-nums-strict pt-0.5 ${
                      selected ? "theme-accent-text" : "theme-text-muted"
                    }`}
                  >
                    {key}
                  </span>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold">{step.title}</h3>
                    <p className="text-xs theme-text-muted leading-relaxed">{step.description}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="home-reveal lg:col-span-7 lg:sticky lg:top-24">
            <article className="squircle-card p-6 space-y-5">
              <header
                className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="flex items-center gap-2.5">
                  <span className="px-2.5 py-1 rounded-full theme-accent-bg text-[10px] font-mono font-bold tabular-nums-strict">
                    {currentStep.badge}
                  </span>
                  <h4 className="text-base font-bold">{currentStep.title}</h4>
                </div>
                <span className="text-[11px] font-mono font-bold text-emerald-500">
                  {currentStep.status}
                </span>
              </header>

              <div
                className="p-4 rounded-2xl bg-black/25 border"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <svg
                  viewBox="0 0 480 240"
                  className="w-full h-48"
                  role="img"
                  aria-label="Blueprint interativo das camadas Bitdefender, GLPI Agent e Backblaze"
                >
                  <g
                    className="transition-opacity duration-300"
                    opacity={currentStep.activeLayer === "bp-layer-01" ? 1 : 0.28}
                  >
                    <path
                      d="M 165 56 C 165 18, 315 18, 315 56 C 315 72, 278 82, 240 82 C 202 82, 165 72, 165 56 Z"
                      fill="#10B981"
                      fillOpacity="0.18"
                      stroke="#10B981"
                      strokeWidth="1.2"
                    />
                    <text
                      x="330"
                      y="44"
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      fontSize="10"
                      fill="#10B981"
                    >
                      01 // BITDEFENDER
                    </text>
                    <line x1="305" y1="42" x2="326" y2="42" stroke="#10B981" strokeWidth="1" />
                  </g>

                  <g
                    className="transition-opacity duration-300"
                    opacity={currentStep.activeLayer === "bp-layer-02" ? 1 : 0.28}
                  >
                    <polygon
                      points="240,92 340,132 240,172 140,132"
                      fill="#141B2D"
                      stroke="#38BDF8"
                      strokeWidth="1"
                    />
                    <polygon
                      points="240,110 278,126 240,142 202,126"
                      fill="#FF5A1F"
                      fillOpacity="0.24"
                      stroke="#FF5A1F"
                      strokeWidth="1.2"
                    />
                    <text
                      x="348"
                      y="135"
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      fontSize="10"
                      fill="#38BDF8"
                    >
                      02 // GLPI AGENT
                    </text>
                    <line x1="336" y1="132" x2="345" y2="132" stroke="#38BDF8" strokeWidth="1" />
                  </g>

                  <g
                    className="transition-opacity duration-300"
                    opacity={currentStep.activeLayer === "bp-layer-03" ? 1 : 0.28}
                  >
                    <polygon
                      points="240,176 328,208 240,236 152,208"
                      fill="#0E172E"
                      stroke="#FF5A1F"
                      strokeWidth="1"
                    />
                    <text
                      x="342"
                      y="210"
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      fontSize="10"
                      fill="#FF8B66"
                    >
                      03 // BACKBLAZE
                    </text>
                    <line x1="324" y1="208" x2="338" y2="208" stroke="#FF5A1F" strokeWidth="1" />
                  </g>
                </svg>
              </div>

              <AnimatePresence mode="wait">
                <motion.ul
                  key={activeStep}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-2"
                >
                  {currentStep.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-center gap-2.5 p-3 rounded-xl theme-pill text-xs font-medium"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </motion.ul>
              </AnimatePresence>

              <footer
                className="pt-3.5 border-t flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <span className="theme-text-muted">{currentStep.log}</span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onNavigate("admin")}
                    className="theme-accent-text font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5" />
                    Painel Admin →
                  </button>
                )}
              </footer>
            </article>
          </div>
        </div>
      </section>

      {/* 4. CONTATO RÁPIDO SOFTLAN TI */}
      <section className="home-reveal squircle-card p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <div className="text-xs font-mono uppercase tracking-wider theme-accent-text font-bold">
            Softlan TI — Soluções em Tecnologia
          </div>
          <p className="text-xs theme-text-muted">
            Curitiba — PR • Suporte corporativo e governança para serventias extrajudiciais.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono">
          <span className="px-3.5 py-2 rounded-xl theme-pill inline-flex items-center gap-2">
            <Mail className="w-3.5 h-3.5 theme-accent-text" />
            comercial@softlanti.com.br
          </span>
          <span className="px-3.5 py-2 rounded-xl theme-pill inline-flex items-center gap-2">
            <Phone className="w-3.5 h-3.5 theme-accent-text" />
            (41) 99854-0088
          </span>
        </div>
      </section>
    </motion.div>
  );
}