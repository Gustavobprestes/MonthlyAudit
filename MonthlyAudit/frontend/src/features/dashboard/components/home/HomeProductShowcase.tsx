import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Database,
  FileDown,
  FileImage,
  FileText,
  History,
  Lock,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { CryptographicAuditSeal } from "../../../../components/SoftlanSystemIcons";
import {
  SOFTLAN_EASE,
  SOFTLAN_SPRING_SNAPPY,
  staggerCardVariants,
  staggerGridVariants,
} from "../../../../lib/motion";
import type { DashboardTabKey } from "../../../../types/audit";
import { EditorialMediaFrame, type MediaHotspot } from "./EditorialMediaFrame";
import {
  IntegrationBrandChip,
  IntegrationBrandMark,
  type IntegrationBrandKey,
} from "./IntegrationBrandLogos";

interface HomeProductShowcaseProps {
  isAdmin: boolean;
  onNavigate: (target: DashboardTabKey) => void;
}

interface PdfSectionDemo {
  id: string;
  label: string;
  metric: string;
  brand: IntegrationBrandKey;
}

interface ClientPresetDemo {
  id: "cartorio" | "corporativo";
  tabLabel: string;
  name: string;
  badge: string;
  glpi: string;
  bitdefender: string;
  zabbix: string;
  backblaze: string;
  holder: string;
  docLabel: string;
  docValue: string;
  phone: string;
}

const CLIENT_PRESETS: ClientPresetDemo[] = [
  {
    id: "cartorio",
    tabLabel: "Serventia CNJ",
    name: "1º Registro de Imóveis • Curitiba",
    badge: "Provimento CNJ ativo",
    glpi: "Entidade #42 • Subentidades",
    bitdefender: "GravityZone • 28 máquinas",
    zabbix: "Host: srv-cartorio-01",
    backblaze: "Cofre B2 • SLA 100%",
    holder: "Dr. Carlos Eduardo",
    docLabel: "Código CNS",
    docValue: "08.123-4",
    phone: "(41) 99988-7766",
  },
  {
    id: "corporativo",
    tabLabel: "Empresa corporativa",
    name: "Grupo Meridian Logística S.A.",
    badge: "SLA corporativo 24×7",
    glpi: "Entidade #87 • Matriz e filiais",
    bitdefender: "GravityZone • 64 máquinas",
    zabbix: "Host: srv-meridian-erp",
    backblaze: "Cofre B2 • 4.2 TB replicados",
    holder: "Mariana Albuquerque",
    docLabel: "CNPJ",
    docValue: "14.892.310/0001-55",
    phone: "(41) 98812-4410",
  },
];

const PDF_DEMO_SECTIONS: PdfSectionDemo[] = [
  {
    id: "bitdefender",
    label: "Bitdefender EDR e licenças",
    metric: "28 / 28 ativos",
    brand: "bitdefender",
  },
  {
    id: "backups",
    label: "Backups Zabbix e Backblaze B2",
    metric: "SLA 100% mês",
    brand: "backblaze",
  },
  {
    id: "glpi",
    label: "Chamados e SLA (GLPI)",
    metric: "42 resolvidos",
    brand: "glpi",
  },
  {
    id: "obito",
    label: "Plantão do Óbito",
    metric: "2 validações",
    brand: "glpi",
  },
  {
    id: "cnj",
    label: "Provimento CNJ (implantação)",
    metric: "94% concluído",
    brand: "glpi",
  },
];

const DESK_HOTSPOTS: MediaHotspot[] = [
  {
    id: "a4-sheet",
    xPercent: 58,
    yPercent: 56,
    label: "Diagramação oficial A4 (WeasyPrint)",
    metric: "210×297mm · 300 DPI",
    description:
      "Papel timbrado ajustado automaticamente com margens superior e inferior calibradas e numeração contínua dos blocos ativos.",
    accentColor: "#f97316",
  },
  {
    id: "laptop-sync",
    xPercent: 78,
    yPercent: 42,
    label: "Busca paralela com selo SHA-256",
    metric: "asyncio.gather()",
    description:
      "GLPI, Bitdefender e Zabbix são consultados simultaneamente no backend em poucos segundos, sem planilhas intermediárias.",
    accentColor: "#34d399",
  },
];

const DELIVERY_HOTSPOTS: MediaHotspot[] = [
  {
    id: "whatsapp",
    xPercent: 72,
    yPercent: 38,
    label: "Entrega no WhatsApp via Digisac",
    metric: "dontOpenTicket: true",
    description:
      "O PDF chega direto no WhatsApp do titular com mensagem personalizada e cadência segura de 12–22s em disparos em lote.",
    accentColor: "#34d399",
  },
  {
    id: "gmail",
    xPercent: 60,
    yPercent: 70,
    label: "Relatório via Gmail corporativo",
    metric: "Escopo gmail.send",
    description:
      "Envio autenticado pela conta Google do analista com PDF oficial em anexo e cartão de assinatura visual integrado.",
    accentColor: "#f97316",
  },
];

const AUTOMATION_STAGES = [
  {
    id: "schedule",
    step: "01",
    title: "Todo dia 05 · 08:00 BRT",
    shortDesc: "Envio recorrente agendado por cliente.",
    detail:
      "O agendador monitora cada envio ativo em horário de Brasília (BRT), permitindo escolher dia do mês (1 a 28), mês de referência (anterior ou atual) e disparo de teste imediato.",
    techTag: "APScheduler • Cron mensal",
    icon: Clock,
  },
  {
    id: "collect",
    step: "02",
    title: "Busca paralela de dados",
    shortDesc: "GLPI, Bitdefender e Zabbix em segundos.",
    detail:
      "Sem intervenção manual, o sistema reúne chamados resolvidos, fila do Plantão do Óbito, licenças Bitdefender EDR e o calendário diário de backups Zabbix e Backblaze B2.",
    techTag: "FastAPI Async • 4 APIs",
    icon: Database,
  },
  {
    id: "seal",
    step: "03",
    title: "Assinatura SHA-256",
    shortDesc: "PDF A4 com timbrado e registro imutável.",
    detail:
      "O relatório é gerado em PDF A4 pelo WeasyPrint com o papel timbrado vinculado, recebendo código criptográfico SHA-256 gravado no PostgreSQL para emissão de 2ª via idêntica.",
    techTag: "WeasyPrint • SHA-256",
    icon: Lock,
  },
  {
    id: "deliver",
    step: "04",
    title: "Entrega multicanal",
    shortDesc: "Gmail OAuth e WhatsApp Digisac.",
    detail:
      "O mesmo relatório assinado segue pelos canais configurados no cliente, registrando status de entrega, destinatários e protocolo Digisac no histórico auditável.",
    techTag: "Gmail + Digisac",
    icon: Send,
  },
];

const HISTORY_LEDGER_SAMPLE = [
  {
    client: "1º Registro de Imóveis",
    month: "2026-11",
    hash: "9f86d081884c7d65",
    channel: "Gmail + Digisac",
    issuedAt: "05/12/2026 · 08:01",
  },
  {
    client: "3º Tabelionato de Notas",
    month: "2026-11",
    hash: "4b227777d4dd1fc6",
    channel: "WhatsApp Digisac",
    issuedAt: "05/12/2026 · 08:03",
  },
  {
    client: "Grupo Meridian Logística",
    month: "2026-11",
    hash: "e3b0c44298fc1c14",
    channel: "Gmail OAuth",
    issuedAt: "05/12/2026 · 08:04",
  },
];

const panelSwapTransition = {
  delay: 0.08,
  duration: 0.44,
  ease: SOFTLAN_EASE,
};

export function HomeProductShowcase({
  isAdmin,
  onNavigate,
}: HomeProductShowcaseProps) {
  const [clientPresetId, setClientPresetId] = useState<"cartorio" | "corporativo">("cartorio");
  const [importedGlpiDemo, setImportedGlpiDemo] = useState(true);
  const [enabledSections, setEnabledSections] = useState<string[]>([
    "bitdefender",
    "backups",
    "glpi",
    "cnj",
  ]);
  const [letterheadStyle, setLetterheadStyle] = useState<"softlan" | "clean">("softlan");
  const [simulatingCollect, setSimulatingCollect] = useState(false);
  const [deliveryChannel, setDeliveryChannel] = useState<"whatsapp" | "gmail">("whatsapp");
  const [activeStageIndex, setActiveStageIndex] = useState(0);
  const [selectedLedgerHash, setSelectedLedgerHash] = useState(HISTORY_LEDGER_SAMPLE[0].hash);

  const activePreset =
    CLIENT_PRESETS.find((preset) => preset.id === clientPresetId) ?? CLIENT_PRESETS[0];

  const activeSections = useMemo(
    () => PDF_DEMO_SECTIONS.filter((sec) => enabledSections.includes(sec.id)),
    [enabledSections]
  );

  const activeStage = AUTOMATION_STAGES[activeStageIndex];

  const togglePdfSection = (id: string) => {
    setEnabledSections((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const triggerSimulatedCollect = () => {
    if (simulatingCollect) return;
    setSimulatingCollect(true);
    window.setTimeout(() => {
      setSimulatingCollect(false);
    }, 950);
  };

  const navigateSafe = (target: DashboardTabKey) => {
    if (!isAdmin && (target === "ecosystems" || target === "accounts" || target === "pdf-studio")) {
      onNavigate("audit");
      return;
    }
    onNavigate(target);
  };

  return (
    <div className="space-y-20">
      {/* =====================================================================
          CAPÍTULO 01 — CLIENTES E TITULARES (ONBOARDING INTERATIVO)
         ===================================================================== */}
      <article className="home-reveal grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        <div className="lg:col-span-5 space-y-5">
          <div className="text-xs font-mono theme-accent-text font-semibold tracking-wide">
            01 / Clientes e titulares
          </div>
          <h2 className="text-[clamp(1.6rem,1.1rem+1.6vw,2.35rem)] font-black tracking-tight leading-[1.12]">
            Conecte 4 ferramentas em um único cadastro de cliente.
          </h2>
          <p className="text-sm sm:text-base theme-text-muted leading-relaxed max-w-[50ch]">
            Vincule cada empresa ou cartório uma única vez unindo entidade do{" "}
            <strong className="theme-text-primary">GLPI</strong>, empresa no{" "}
            <strong className="theme-text-primary">Bitdefender</strong> e servidor no{" "}
            <strong className="theme-text-primary">Zabbix e Backblaze B2</strong>. Alterne os perfis
            ao lado para testar a adaptação automática.
          </p>

          <ul className="space-y-2.5 text-xs sm:text-sm">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>
                Importação automática de <strong>CNS, CPF/CNPJ, razão social e e-mails</strong> a
                partir do chamado de implantação no GLPI.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>
                Múltiplos números de WhatsApp e e-mails preenchidos automaticamente na hora de
                enviar.
              </span>
            </li>
          </ul>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => navigateSafe("ecosystems")}
              className="ui-btn theme-accent-bg"
            >
              <Database className="w-4 h-4" />
              Ver clientes
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigateSafe("accounts")}
              className="ui-btn ui-btn-secondary"
            >
              <Building2 className="w-4 h-4 theme-accent-text" />
              Gerenciar titulares
            </button>
          </div>
        </div>

        {/* Painel interativo de cliente + extrator GLPI */}
        <div className="lg:col-span-7">
          <div className="squircle-card p-5 sm:p-6 space-y-5">
            <div
              className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="inline-flex p-1 rounded-xl theme-pill gap-1">
                {CLIENT_PRESETS.map((preset) => {
                  const active = preset.id === clientPresetId;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setClientPresetId(preset.id)}
                      className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? "theme-accent-bg"
                          : "theme-text-muted hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="home-preset-pill"
                          transition={SOFTLAN_SPRING_SNAPPY}
                          className="absolute inset-0 rounded-lg theme-accent-bg -z-10"
                        />
                      )}
                      <span className="relative z-10">{preset.tabLabel}</span>
                    </button>
                  );
                })}
              </div>

              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-mono font-bold text-emerald-400">
                {activePreset.badge}
              </span>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activePreset.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0, transition: panelSwapTransition }}
                exit={{ opacity: 0, y: -8, transition: { duration: 0.2, ease: SOFTLAN_EASE } }}
                className="space-y-4"
              >
                <div>
                  <div className="text-[11px] font-mono theme-text-muted">Cliente vinculado</div>
                  <h3 className="text-base font-bold mt-0.5">{activePreset.name}</h3>
                </div>

                <motion.div
                  variants={staggerGridVariants}
                  initial="initial"
                  animate="animate"
                  className="grid sm:grid-cols-2 gap-3"
                >
                  <motion.div variants={staggerCardVariants}>
                    <IntegrationBrandChip brand="glpi" sublabel={activePreset.glpi} />
                  </motion.div>
                  <motion.div variants={staggerCardVariants}>
                    <IntegrationBrandChip brand="bitdefender" sublabel={activePreset.bitdefender} />
                  </motion.div>
                  <motion.div variants={staggerCardVariants}>
                    <IntegrationBrandChip brand="zabbix" sublabel={activePreset.zabbix} />
                  </motion.div>
                  <motion.div variants={staggerCardVariants}>
                    <IntegrationBrandChip brand="backblaze" sublabel={activePreset.backblaze} />
                  </motion.div>
                </motion.div>

                <div
                  className="p-4 rounded-2xl border space-y-3 transition-colors duration-300"
                  style={{
                    borderColor: importedGlpiDemo ? "var(--accent)" : "var(--border-subtle)",
                    backgroundColor: "var(--bg-elevated)",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <IntegrationBrandMark brand="glpi" size={18} />
                      <span>Importação automática de titular</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setImportedGlpiDemo((prev) => !prev)}
                      className="ui-btn ui-btn-sm ui-btn-secondary"
                    >
                      {importedGlpiDemo ? "Limpar campos" : "Importar dados do GLPI"}
                    </button>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-xl theme-pill">
                      <div className="text-[10px] font-mono theme-text-muted">Titular</div>
                      <div className="font-semibold mt-0.5 truncate">
                        {importedGlpiDemo ? activePreset.holder : "Aguardando importação..."}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl theme-pill">
                      <div className="text-[10px] font-mono theme-text-muted">
                        {activePreset.docLabel}
                      </div>
                      <div className="font-mono font-semibold mt-0.5 tabular-nums-strict truncate">
                        {importedGlpiDemo ? activePreset.docValue : "—"}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl theme-pill">
                      <div className="text-[10px] font-mono theme-text-muted">WhatsApp</div>
                      <div className="font-mono font-semibold mt-0.5 tabular-nums-strict">
                        {importedGlpiDemo ? activePreset.phone : "—"}
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </article>

      <hr style={{ borderColor: "var(--border-subtle)" }} />

      {/* =====================================================================
          CAPÍTULO 02 — ESTÚDIO DE AUDITORIA E MODELOS DE PDF A4
         ===================================================================== */}
      <article className="home-reveal space-y-8">
        <div className="grid lg:grid-cols-12 gap-8 items-end">
          <div className="lg:col-span-7 space-y-3">
            <div className="text-xs font-mono theme-accent-text font-semibold tracking-wide">
              02 / Estúdio de auditoria e modelos de PDF
            </div>
            <h2 className="text-[clamp(1.6rem,1.1rem+1.6vw,2.35rem)] font-black tracking-tight leading-[1.12]">
              Reúna os indicadores do mês e gere o PDF oficial sem planilhas.
            </h2>
            <p className="text-sm sm:text-base theme-text-muted leading-relaxed max-w-[58ch]">
              Explore os marcadores sobre o quadro de auditoria ou marque e desmarque seções abaixo
              para ver a folha A4 renumerar o sumário automaticamente.
            </p>
          </div>
          <div className="lg:col-span-5 flex lg:justify-end gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => onNavigate("audit")}
              className="ui-btn theme-accent-bg"
            >
              <FileText className="w-4 h-4" />
              Abrir estúdio
            </button>
            <button
              type="button"
              onClick={() => navigateSafe("pdf-studio")}
              className="ui-btn ui-btn-secondary"
            >
              <FileImage className="w-4 h-4 theme-accent-text" />
              Modelos de PDF
            </button>
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-7 items-stretch">
          {/* Coluna esquerda: Quadro 3D harmonizado do projeto + Controles */}
          <div className="lg:col-span-6 space-y-5 flex flex-col justify-between">
            <div className="relative rounded-3xl overflow-hidden">
              <EditorialMediaFrame
                src="/assets/hero/hero-frame-02-auditoria.webp"
                alt="Painéis translúcidos de auditoria mensal com gráficos de conformidade e selo criptográfico SHA-256"
                tag="WeasyPrint A4 • 210×297mm"
                caption="Clique nos marcadores sobre o painel para ver detalhes da diagramação e da coleta."
                aspectClass="aspect-[16/10]"
                hotspots={DESK_HOTSPOTS}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "radial-gradient(65% 75% at 72% 46%, color-mix(in oklch, var(--accent) 48%, transparent) 0%, transparent 76%)",
                  mixBlendMode: "color",
                  opacity: 0.65,
                }}
              />
            </div>

            <div className="squircle-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-bold">
                  <SlidersHorizontal className="w-4 h-4 theme-accent-text" />
                  Seções incluídas no relatório
                </span>
                <button
                  type="button"
                  onClick={triggerSimulatedCollect}
                  className="ui-btn ui-btn-sm ui-btn-secondary"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 theme-accent-text ${
                      simulatingCollect ? "animate-spin" : ""
                    }`}
                  />
                  {simulatingCollect ? "Buscando dados..." : "Buscar dados"}
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-2">
                {PDF_DEMO_SECTIONS.map((sec) => {
                  const active = enabledSections.includes(sec.id);
                  const order = activeSections.findIndex((item) => item.id === sec.id);
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => togglePdfSection(sec.id)}
                      aria-pressed={active}
                      className={`px-3 py-2 rounded-xl border text-left text-xs flex items-center justify-between gap-2 transition-all duration-300 cursor-pointer ${
                        active ? "theme-pill font-semibold" : "opacity-55 hover:opacity-85"
                      }`}
                      style={{
                        borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                      }}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-md font-mono text-[10px] font-black flex items-center justify-center shrink-0 tabular-nums-strict ${
                            active ? "theme-accent-bg" : "bg-black/20 theme-text-muted"
                          }`}
                        >
                          {active ? `${order + 1}.` : "—"}
                        </span>
                        <span className="truncate">{sec.label}</span>
                      </span>
                      <IntegrationBrandMark brand={sec.brand} size={15} className="shrink-0" />
                    </button>
                  );
                })}
              </div>

              <div
                className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <span className="text-[11px] theme-text-muted">Estilo do papel timbrado</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLetterheadStyle("softlan")}
                    className={`ui-btn ui-btn-sm ${
                      letterheadStyle === "softlan" ? "theme-accent-bg" : "ui-btn-secondary"
                    }`}
                  >
                    Timbrado Softlan
                  </button>
                  <button
                    type="button"
                    onClick={() => setLetterheadStyle("clean")}
                    className={`ui-btn ui-btn-sm ${
                      letterheadStyle === "clean" ? "theme-accent-bg" : "ui-btn-secondary"
                    }`}
                  >
                    Executivo limpo
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Coluna direita: Folha A4 viva com renumeração fluida */}
          <div className="lg:col-span-6 squircle-card p-5 sm:p-7 flex flex-col justify-between gap-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold">Prévia dinâmica do relatório A4</h3>
              <span className="text-[11px] font-mono theme-accent-text font-semibold tabular-nums-strict">
                {activeSections.length} blocos numerados
              </span>
            </div>

            <div className="relative mx-auto w-full max-w-[440px] rounded-2xl bg-white text-slate-900 p-5 sm:p-6 shadow-2xl border border-slate-200 flex flex-col justify-between gap-5 flex-1 overflow-hidden">
              <AnimatePresence>
                {simulatingCollect && (
                  <motion.div
                    initial={{ scaleX: 0, opacity: 1 }}
                    animate={{ scaleX: 1, opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.88, ease: "easeInOut" }}
                    style={{ transformOrigin: "left center" }}
                    className="absolute top-0 left-0 right-0 h-1 bg-orange-500"
                  />
                )}
              </AnimatePresence>

              <div className="space-y-4">
                <div
                  className={`rounded-xl p-3.5 transition-colors duration-500 ${
                    letterheadStyle === "softlan"
                      ? "bg-slate-950 text-white border-l-4 border-orange-500"
                      : "bg-slate-100 text-slate-900 border border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span
                      className={
                        letterheadStyle === "softlan"
                          ? "text-orange-400 font-bold"
                          : "text-orange-600 font-bold"
                      }
                    >
                      Softlan TI • Relatório mensal
                    </span>
                    <span className="opacity-70">2026-11</span>
                  </div>
                  <div className="text-sm font-black mt-1">{activePreset.name}</div>
                  <div className="text-[10px] opacity-75">
                    Titular: {activePreset.holder} • {activePreset.docLabel} {activePreset.docValue}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-xs font-black text-slate-900 tabular-nums-strict">
                      {simulatingCollect ? "..." : "42/42"}
                    </div>
                    <div className="text-[9px] font-mono text-slate-500">SLA GLPI</div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-xs font-black text-emerald-700 tabular-nums-strict">
                      {simulatingCollect ? "..." : "100%"}
                    </div>
                    <div className="text-[9px] font-mono text-slate-500">Backups B2</div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-xs font-black text-slate-900 tabular-nums-strict">
                      {simulatingCollect ? "..." : "28/28"}
                    </div>
                    <div className="text-[9px] font-mono text-slate-500">EDR ativo</div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[10px] font-mono text-slate-500 font-bold">
                    Sumário gerado automaticamente
                  </div>
                  <AnimatePresence initial={false}>
                    {activeSections.map((sec, idx) => (
                      <motion.div
                        key={sec.id}
                        layout
                        initial={{ opacity: 0, y: -8 }}
                        animate={{
                          opacity: 1,
                          y: 0,
                          transition: { delay: 0.05, duration: 0.36, ease: SOFTLAN_EASE },
                        }}
                        exit={{
                          opacity: 0,
                          y: 6,
                          transition: { duration: 0.2, ease: SOFTLAN_EASE },
                        }}
                        className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="font-bold text-slate-800 truncate">
                          <span className="font-mono text-orange-600 mr-1.5">{idx + 1}.</span>
                          {sec.label}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500 shrink-0 tabular-nums-strict">
                          {sec.metric}
                        </span>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-[10px] font-mono text-slate-500">
                <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  SHA-256 verificado
                </span>
                <span className="tabular-nums-strict">
                  Pág. 1 / {Math.max(2, activeSections.length)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <CryptographicAuditSeal hash="9f86d081884c7d659a2feaa0c55ad015" />
              <span className="text-[11px] font-mono theme-text-muted">
                Cópia salva no histórico
              </span>
            </div>
          </div>
        </div>
      </article>

      <hr style={{ borderColor: "var(--border-subtle)" }} />

      {/* =====================================================================
          CAPÍTULO 03 — ENTREGA MULTICANAL (QUADRO 3D HARMONIZADO + CANAIS)
         ===================================================================== */}
      <article className="home-reveal grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        <div className="lg:col-span-6 relative rounded-3xl overflow-hidden">
          <EditorialMediaFrame
            src="/assets/hero/hero-frame-03-entrega.webp"
            alt="Console executivo de vidro escuro com anéis luminosos indicando envio concluído do relatório mensal"
            tag="Entrega direta ao titular"
            caption="Clique nos marcadores para alternar entre a prévia de WhatsApp e de Gmail."
            aspectClass="aspect-[16/10]"
            hotspots={DELIVERY_HOTSPOTS}
            activeHotspotId={deliveryChannel}
            onSelectHotspot={(spotId) => {
              if (spotId === "whatsapp" || spotId === "gmail") {
                setDeliveryChannel(spotId);
              }
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(65% 75% at 70% 48%, color-mix(in oklch, var(--accent) 48%, transparent) 0%, transparent 76%)",
              mixBlendMode: "color",
              opacity: 0.62,
            }}
          />
        </div>

        <div className="lg:col-span-6 space-y-5">
          <div className="text-xs font-mono theme-accent-text font-semibold tracking-wide">
            03 / Entrega multicanal
          </div>
          <h2 className="text-[clamp(1.6rem,1.1rem+1.6vw,2.35rem)] font-black tracking-tight leading-[1.12]">
            Envie por Gmail ou WhatsApp Digisac sem abrir chamado na fila.
          </h2>
          <p className="text-sm sm:text-base theme-text-muted leading-relaxed">
            Envie um relatório individual ou dispare dezenas de clientes em sequência com intervalo
            seguro (<code className="font-mono">12–22s</code> entre destinatários), parâmetro{" "}
            <code className="font-mono">dontOpenTicket: true</code> e registro completo de envio.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDeliveryChannel("whatsapp")}
              className={`ui-btn ui-btn-sm ${
                deliveryChannel === "whatsapp" ? "theme-accent-bg" : "ui-btn-secondary"
              }`}
            >
              <IntegrationBrandMark brand="whatsapp" size={16} />
              WhatsApp via Digisac
            </button>
            <button
              type="button"
              onClick={() => setDeliveryChannel("gmail")}
              className={`ui-btn ui-btn-sm ${
                deliveryChannel === "gmail" ? "theme-accent-bg" : "ui-btn-secondary"
              }`}
            >
              <IntegrationBrandMark brand="gmail" size={16} />
              Gmail corporativo
            </button>
          </div>

          <div className="squircle-card p-5">
            <AnimatePresence mode="wait">
              {deliveryChannel === "whatsapp" ? (
                <motion.div
                  key="wa-preview"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0, transition: panelSwapTransition }}
                  exit={{ opacity: 0, y: -8, transition: { duration: 0.2, ease: SOFTLAN_EASE } }}
                  className="space-y-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <IntegrationBrandMark brand="digisac" size={20} />
                      <IntegrationBrandMark brand="whatsapp" size={20} />
                      <h3 className="text-xs font-bold">Digisac → WhatsApp Business</h3>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 font-mono text-[10px] font-bold">
                      dontOpenTicket: true
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#0b141a] text-slate-100 border border-emerald-500/30 space-y-2">
                    <div className="px-2.5 py-1.5 rounded-lg bg-[#202c33] text-[11px] font-mono flex items-center justify-between gap-2">
                      <span className="truncate text-emerald-300">
                        Auditoria_Mensal_Softlan_2026-11.pdf
                      </span>
                      <span className="text-slate-400 shrink-0">PDF</span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-200">
                      Olá, <strong>{activePreset.holder}</strong>! Segue o relatório mensal de TI
                      referente ao mês de referência <strong>2026-11</strong>.
                    </p>
                    <div className="text-[10px] font-mono text-emerald-400">
                      Integridade SHA-256: 9f86d081884c7d65
                    </div>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="gmail-preview"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0, transition: panelSwapTransition }}
                  exit={{ opacity: 0, y: -8, transition: { duration: 0.2, ease: SOFTLAN_EASE } }}
                  className="space-y-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <IntegrationBrandMark brand="gmail" size={20} />
                      <h3 className="text-xs font-bold">Gmail OAuth 2.0 (escopo gmail.send)</h3>
                    </div>
                    <span className="px-2 py-0.5 rounded-md theme-pill font-mono text-[10px] theme-accent-text font-bold">
                      Assinatura integrada
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl theme-pill space-y-2 text-xs">
                    <div
                      className="text-[11px] font-mono theme-text-muted pb-2 border-b"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div>
                        <strong className="theme-text-primary">Para:</strong>{" "}
                        titular@1ricuritiba.com.br
                      </div>
                      <div>
                        <strong className="theme-text-primary">Assunto:</strong> Relatório mensal de
                        TI — Novembro de 2026
                      </div>
                    </div>
                    <p className="text-xs theme-text-muted leading-relaxed">
                      Segue em anexo o relatório executivo mensal consolidado pela Softlan TI com os
                      indicadores de chamados, proteção EDR e backups.
                    </p>
                    <div className="text-[10px] font-mono text-emerald-500 font-semibold">
                      + Anexo PDF assinado + Cartão de assinatura visual do analista
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate("whatsapp")}
              className="ui-btn theme-accent-bg"
            >
              <Send className="w-4 h-4" />
              Abrir WhatsApp
            </button>
            <button
              type="button"
              onClick={() => onNavigate("schedules")}
              className="ui-btn ui-btn-secondary"
            >
              <Mail className="w-4 h-4 theme-accent-text" />
              Ver agendamentos
            </button>
          </div>
        </div>
      </article>

      <hr style={{ borderColor: "var(--border-subtle)" }} />

      {/* =====================================================================
          CAPÍTULO 04 — AGENDAMENTOS E HISTÓRICO IMUTÁVEL
         ===================================================================== */}
      <article className="home-reveal space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-mono theme-accent-text font-semibold tracking-wide">
              04 / Agendamentos e histórico imutável
            </div>
            <h2 className="text-[clamp(1.6rem,1.1rem+1.6vw,2.35rem)] font-black tracking-tight leading-[1.12]">
              Rotina mensal automática com histórico auditável.
            </h2>
            <p className="text-sm theme-text-muted leading-relaxed">
              Selecione cada etapa abaixo para ver como funciona o fechamento mensal automático — do
              agendamento à guarda com código SHA-256 para emissão de 2ª via.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate("schedules")}
              className="ui-btn theme-accent-bg"
            >
              <CalendarClock className="w-4 h-4" />
              Abrir agendamentos
            </button>
            <button
              type="button"
              onClick={() => onNavigate("history")}
              className="ui-btn ui-btn-secondary"
            >
              <History className="w-4 h-4 theme-accent-text" />
              Ver histórico
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {AUTOMATION_STAGES.map((stage, idx) => {
            const StageIcon = stage.icon;
            const isSelected = idx === activeStageIndex;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => setActiveStageIndex(idx)}
                aria-pressed={isSelected}
                className={`squircle-card p-4 text-left flex items-start gap-3 transition-all duration-300 cursor-pointer ${
                  isSelected ? "shadow-lg" : "opacity-80 hover:opacity-100"
                }`}
                style={{
                  borderColor: isSelected ? "var(--accent)" : "var(--border-subtle)",
                }}
              >
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors duration-300 ${
                    isSelected ? "theme-accent-bg" : "theme-pill theme-accent-text"
                  }`}
                >
                  <StageIcon className="w-4 h-4" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[10px] font-mono theme-accent-text font-bold">
                    Etapa {stage.step}
                  </div>
                  <h3 className="text-xs font-bold">{stage.title}</h3>
                  <p className="text-[11px] theme-text-muted leading-relaxed">{stage.shortDesc}</p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="squircle-card p-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeStage.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0, transition: panelSwapTransition }}
              exit={{ opacity: 0, y: -8, transition: { duration: 0.2, ease: SOFTLAN_EASE } }}
              className="flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1 max-w-3xl">
                <div className="text-xs font-bold flex items-center gap-2">
                  <span className="font-mono theme-accent-text">{activeStage.step}.</span>
                  <span>{activeStage.title}</span>
                </div>
                <p className="text-xs sm:text-sm theme-text-muted leading-relaxed">
                  {activeStage.detail}
                </p>
              </div>
              <span className="px-3 py-1.5 rounded-xl theme-pill font-mono text-[11px] font-semibold theme-accent-text shrink-0 self-start md:self-center">
                {activeStage.techTag}
              </span>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="squircle-card p-5 overflow-x-auto">
          <div
            className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <span className="text-xs font-bold">
              Histórico auditável (selecione uma linha para conferir o código SHA-256)
            </span>
            <span className="text-[11px] font-mono text-emerald-500 font-semibold">
              SHA-256 selecionado: {selectedLedgerHash}
            </span>
          </div>
          <table className="w-full text-left text-xs">
            <caption className="sr-only">
              Exemplos de relatórios mensais assinados com hash criptográfico SHA-256
            </caption>
            <thead className="text-[10px] font-mono theme-text-muted">
              <tr>
                <th scope="col" className="py-2 pr-4">
                  Cliente
                </th>
                <th scope="col" className="py-2 pr-4">
                  Mês de referência
                </th>
                <th scope="col" className="py-2 pr-4">
                  Selo SHA-256
                </th>
                <th scope="col" className="py-2 pr-4">
                  Canal de envio
                </th>
                <th scope="col" className="py-2 pr-4">
                  Emitido em
                </th>
                <th scope="col" className="py-2 text-right">
                  Ação
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-current/10">
              {HISTORY_LEDGER_SAMPLE.map((row) => {
                const selected = row.hash === selectedLedgerHash;
                return (
                  <tr
                    key={row.hash}
                    onClick={() => setSelectedLedgerHash(row.hash)}
                    className={`cursor-pointer transition-colors duration-200 ${
                      selected ? "bg-[var(--bg-hover)]" : "hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    <td className="py-2.5 pr-4 font-semibold whitespace-nowrap">{row.client}</td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums-strict whitespace-nowrap">
                      {row.month}
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-mono text-emerald-400">
                        <ShieldCheck className="w-3 h-3" />
                        {row.hash}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 theme-text-muted whitespace-nowrap">
                      {row.channel}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[11px] theme-text-muted tabular-nums-strict whitespace-nowrap">
                      {row.issuedAt}
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onNavigate("history");
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold theme-accent-text hover:underline cursor-pointer"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        Ver histórico
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
}