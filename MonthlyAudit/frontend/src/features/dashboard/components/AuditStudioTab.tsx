import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FileDown,
  FileImage,
  FileText,
  HardDrive,
  HeartPulse,
  LayoutGrid,
  Monitor,
  Plus,
  RefreshCw,
  Search,
  Server,
  SlidersHorizontal,
  UserCheck,
} from "lucide-react";
import { AnimatedSelect } from "../../../components/AnimatedSelect";
import { MonthYearPicker } from "../../../components/MonthYearPicker";
import {
  CloudStorageNasIcon,
  EmptyAuditStudioIllustration,
  EndpointAntivirusIcon,
  ExternalBackupDriveIcon,
  IconBackupVault,
  IconBitdefenderShield,
  IconGlpiService,
  RackServerIcon,
  SuperellipseTile,
  WorkstationDesktopIcon,
} from "../../../components/SoftlanSystemIcons";
import type { ToastTone } from "../../../components/ToastStack";
import { pageTransitionVariants } from "../../../lib/motion";
import type {
  AuditPayload,
  ClientAccount,
  ClientMapping,
  DashboardTabKey,
  PdfLetterhead,
  ReportTemplate,
} from "../../../types/audit";
import { isServerAsset, normalizeSearch } from "../constants";

interface AuditStudioTabProps {
  clients: ClientMapping[];
  clientAccounts: ClientAccount[];
  templates: ReportTemplate[];
  letterheads: PdfLetterhead[];
  isAdmin: boolean;
  selectedClientId: string;
  referenceMonth: string;
  auditData: AuditPayload | null;
  collecting: boolean;
  collectError: string | null;
  exporting: boolean;
  onSelectClientId: (clientId: string) => void;
  onChangeReferenceMonth: (month: string) => void;
  onChangeAuditData: React.Dispatch<React.SetStateAction<AuditPayload | null>>;
  onCollect: () => Promise<void>;
  onExportPdf: () => Promise<void>;
  onNavigate: (target: DashboardTabKey) => void;
  onScheduleForClient: (clientId: string) => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

const SECTION_TOGGLES: { key: keyof AuditPayload; label: string }[] = [
  { key: "show_bitdefender", label: "Antivírus (Bitdefender)" },
  { key: "show_backups", label: "Backups" },
  { key: "show_glpi_tickets", label: "Chamados (GLPI)" },
  { key: "show_plantao_obito", label: "Plantão do Óbito" },
  { key: "show_provimento_cnj", label: "Provimento CNJ" },
  { key: "show_glpi_inventory", label: "Lista de Máquinas" },
];

function formatTaskDayMonth(rawDate?: string): string {
  if (!rawDate) return "";
  const clean = rawDate.trim();
  const isoMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[3]}/${isoMatch[2]}`;
  const brMatch = clean.match(/^(\d{2})\/(\d{2})(?:\/\d{4})?/);
  if (brMatch) return `${brMatch[1]}/${brMatch[2]}`;
  return "";
}

export function AuditStudioTab({
  clients,
  clientAccounts,
  templates,
  letterheads,
  isAdmin,
  selectedClientId,
  referenceMonth,
  auditData,
  collecting,
  collectError,
  exporting,
  onSelectClientId,
  onChangeReferenceMonth,
  onChangeAuditData,
  onCollect,
  onExportPdf,
  onNavigate,
  onScheduleForClient,
  onNotify,
}: AuditStudioTabProps) {
  const [auditSubView, setAuditSubView] = useState<"all" | "executive" | "backups" | "assets">(
    "all"
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [assetSearch, setAssetSearch] = useState("");
  const [assetStatusFilter, setAssetStatusFilter] = useState<"all" | "protected" | "blocked">(
    "all"
  );

  const handleCollectClick = async () => {
    setAuditSubView("all");
    setSelectedTemplateId("");
    setAssetSearch("");
    setAssetStatusFilter("all");
    await onCollect();
  };

  const applyTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId);
    if (!tplId || !auditData) return;

    const tpl = templates.find((t) => String(t.id) === tplId);
    if (!tpl) return;

    onChangeAuditData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        template_name: tpl.name,
        letterhead_id:
          tpl.letterhead_id !== undefined ? tpl.letterhead_id : (prev.letterhead_id ?? null),
        show_glpi_tickets: tpl.show_glpi_tickets,
        show_glpi_inventory: tpl.show_glpi_inventory,
        show_provimento_cnj: tpl.show_provimento_cnj,
        show_plantao_obito:
          tpl.show_plantao_obito !== undefined ? tpl.show_plantao_obito : prev.show_plantao_obito,
        show_bitdefender: tpl.show_bitdefender,
        show_backups: tpl.show_backups,
        executive_summary:
          tpl.default_executive_summary && tpl.default_executive_summary.trim()
            ? tpl.default_executive_summary
            : prev.executive_summary,
      };
    });
    onNotify(`Modelo "${tpl.name}" aplicado.`, "info");
  };

  const selectedClientHolder = useMemo(() => {
    if (!selectedClientId) return null;
    const client = clients.find((c) => String(c.id) === selectedClientId);
    if (!client) return null;
    if (client.client_account_id) {
      const byId = clientAccounts.find((a) => a.id === client.client_account_id);
      if (byId) return byId;
    }
    return clientAccounts.find((a) => a.glpi_entity_id === client.glpi_entity_id) || null;
  }, [selectedClientId, clients, clientAccounts]);

  const filteredUnifiedAssets = useMemo(() => {
    const base = auditData?.unified_assets ?? [];
    const term = normalizeSearch(assetSearch);
    return base.filter((asset) => {
      if (assetStatusFilter === "protected" && !asset.is_protected) return false;
      if (assetStatusFilter === "blocked" && asset.blocked_count === 0 && asset.is_protected) {
        return false;
      }
      if (!term) return true;
      const haystack = normalizeSearch(
        `${asset.endpoint_id} ${asset.hostname} ${asset.ip} ${asset.os} ${asset.cpu} ${asset.ram} ${asset.gpu} ${asset.remediation_status}`
      );
      return term.split(/\s+/).every((token) => haystack.includes(token));
    });
  }, [auditData?.unified_assets, assetSearch, assetStatusFilter]);

  const dynamicPdfSectionNumbers = useMemo(() => {
    const map: Partial<Record<keyof AuditPayload, number>> = {};
    if (!auditData) return map;
    let counter = 0;
    if (auditData.show_bitdefender && auditData.bitdefender_summary) {
      counter += 1;
      map.show_bitdefender = counter;
    }
    if (
      auditData.show_backups &&
      auditData.backup_summary &&
      (auditData.backup_summary.active_channels?.length ?? 0) > 0
    ) {
      counter += 1;
      map.show_backups = counter;
    }
    if (auditData.show_glpi_tickets && auditData.glpi_summary) {
      counter += 1;
      map.show_glpi_tickets = counter;
    }
    if (auditData.show_provimento_cnj && auditData.provimento_cnj?.has_project) {
      counter += 1;
      map.show_provimento_cnj = counter;
    }
    return map;
  }, [auditData]);

  const backupChannels = auditData?.backup_summary?.active_channels ?? [];
  const cnjTasks = auditData?.provimento_cnj?.tasks ?? [];
  const plantaoObitoList = auditData?.plantao_obito ?? [];
  const collectionWarnings = Array.isArray(auditData?.collection_warnings)
    ? (auditData.collection_warnings as string[])
    : [];

  return (
    <motion.div
      key="tab-audit"
      variants={pageTransitionVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="space-y-5 w-full"
    >
      <section className="squircle-card p-5 space-y-3 relative z-30">
        <div className="grid md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5">
            <label className="block text-[11px] font-mono uppercase tracking-wider theme-text-muted mb-2">
              Cliente
            </label>
            <AnimatedSelect
              value={selectedClientId}
              onChange={onSelectClientId}
              placeholder="Escolha o cliente..."
              options={clients.map((c) => ({
                value: String(c.id),
                label: c.display_name,
                sublabel: `GLPI #${c.glpi_entity_id}${
                  c.zabbix_host_slug ? ` • Zabbix: ${c.zabbix_host_slug}` : ""
                }`,
              }))}
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-[11px] font-mono uppercase tracking-wider theme-text-muted mb-2">
              Mês de referência
            </label>
            <MonthYearPicker value={referenceMonth} onChange={onChangeReferenceMonth} />
          </div>

          <div className="md:col-span-4 flex gap-3">
            <button
              type="button"
              disabled={!selectedClientId || collecting}
              onClick={handleCollectClick}
              className="flex-1 ui-btn theme-accent-bg"
            >
              <RefreshCw className={`w-4 h-4 ${collecting ? "animate-spin" : ""}`} />
              {collecting ? "Buscando dados..." : "Buscar dados"}
            </button>
          </div>
        </div>

        {selectedClientHolder && (
          <div
            className="pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <span className="inline-flex items-center gap-2 theme-text-muted">
              <UserCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              Titular: <strong className="theme-text-primary">{selectedClientHolder.holder_name}</strong>{" "}
              ({selectedClientHolder.registry_class})
              {selectedClientHolder.cns_code ? ` • CNS ${selectedClientHolder.cns_code}` : ""}
            </span>
            {selectedClientHolder.emails.length > 0 && (
              <button
                type="button"
                onClick={() => onScheduleForClient(selectedClientId)}
                className="font-semibold theme-accent-text hover:underline cursor-pointer"
              >
                Agendar envio ({selectedClientHolder.emails[0]}) →
              </button>
            )}
          </div>
        )}
      </section>

      {collectError && (
        <div
          role="alert"
          className="squircle-card p-4 border border-red-500/40 bg-red-500/10 flex items-start gap-3 text-xs"
        >
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold text-red-400">Algo deu errado ao buscar os dados</div>
            <p className="theme-text-secondary leading-relaxed">{collectError}</p>
          </div>
        </div>
      )}

      {!collecting && collectionWarnings.length > 0 && (
        <div
          role="status"
          className="squircle-card p-4 border border-amber-500/40 bg-amber-500/10 flex items-start gap-3 text-xs"
        >
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold text-amber-400">Alguns dados vieram incompletos</div>
            <ul className="list-disc pl-4 space-y-0.5 theme-text-secondary">
              {collectionWarnings.map((warn, idx) => (
                <li key={idx}>{warn}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {collecting ? (
        <div className="space-y-5" aria-busy="true" aria-label="Buscando dados do cliente">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="squircle-card p-5 space-y-4">
                <div className="flex justify-between items-center">
                  <div className="h-3.5 w-28 ui-skeleton" />
                  <div className="h-9 w-9 ui-skeleton rounded-xl" />
                </div>
                <div className="h-8 w-36 ui-skeleton" />
                <div className="h-3 w-44 ui-skeleton" />
              </div>
            ))}
          </div>
          <div className="squircle-card p-6 space-y-4">
            <div className="h-4 w-56 ui-skeleton" />
            <div className="h-28 w-full ui-skeleton" />
          </div>
        </div>
      ) : clients.length === 0 ? (
        <div className="squircle-card p-10 text-center space-y-4">
          <EmptyAuditStudioIllustration />
          <p className="text-sm theme-text-muted">
            Você ainda não cadastrou nenhum cliente.
          </p>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate("ecosystems")}
              className="ui-btn theme-accent-bg"
            >
              <Plus className="w-4 h-4" />
              Cadastrar primeiro cliente
            </button>
          )}
        </div>
      ) : (
        !auditData && (
          <div className="squircle-card p-10 text-center space-y-3">
            <EmptyAuditStudioIllustration />
            <h3 className="text-sm font-bold">Escolha um cliente para começar</h3>
            <p className="text-xs theme-text-muted max-w-md mx-auto">
              Selecione o cliente e o mês acima, depois clique em Buscar dados para montar o
              relatório com chamados, antivírus, backups e inventário.
            </p>
          </div>
        )
      )}

      {!collecting && auditData && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="space-y-5 relative z-10"
        >
          <section className="squircle-card p-4 sm:p-5 space-y-4 relative z-20">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <SlidersHorizontal className="w-4 h-4 theme-accent-text shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-xs font-bold uppercase tracking-wider truncate">
                    Montagem do PDF — {auditData.client_name}
                  </h2>
                  <p className="text-[11px] theme-text-muted">
                    Ative só o que faz sentido mostrar. A numeração das seções se ajusta sozinha no
                    PDF.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="w-full sm:w-52">
                  <AnimatedSelect
                    value={selectedTemplateId}
                    onChange={applyTemplate}
                    searchable={false}
                    placeholder="Usar modelo pronto..."
                    options={[
                      { value: "", label: "Montagem manual" },
                      ...templates.map((t) => ({ value: String(t.id), label: t.name })),
                    ]}
                  />
                </div>

                <div className="w-full sm:w-56">
                  <AnimatedSelect
                    value={auditData.letterhead_id ? String(auditData.letterhead_id) : ""}
                    onChange={(val) =>
                      onChangeAuditData((prev) =>
                        prev ? { ...prev, letterhead_id: val ? Number(val) : null } : prev
                      )
                    }
                    searchable={false}
                    placeholder="Papel timbrado padrão"
                    options={[
                      { value: "", label: "Papel timbrado padrão" },
                      ...letterheads.map((lh) => ({
                        value: String(lh.id),
                        label: lh.name,
                        sublabel: `Topo ${lh.margin_top_mm}mm • Base ${lh.margin_bottom_mm}mm`,
                      })),
                    ]}
                  />
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onNavigate("pdf-studio")}
                    className="ui-btn ui-btn-secondary"
                  >
                    <FileImage className="w-4 h-4 theme-accent-text" />
                    Modelos de PDF
                  </button>
                )}

                <button
                  type="button"
                  disabled={exporting}
                  onClick={onExportPdf}
                  className="ui-btn theme-accent-bg shadow-lg w-full sm:w-auto"
                >
                  <FileDown className="w-4 h-4" />
                  {exporting ? "Gerando PDF..." : "Baixar PDF"}
                </button>
              </div>
            </div>

            <div
              className="flex flex-wrap items-center gap-2 pt-3 border-t"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {SECTION_TOGGLES.map((toggle) => {
                const active = Boolean(auditData[toggle.key]);
                const sectionNum = dynamicPdfSectionNumbers[toggle.key];
                return (
                  <button
                    key={String(toggle.key)}
                    type="button"
                    onClick={() =>
                      onChangeAuditData((prev) =>
                        prev ? { ...prev, [toggle.key]: !active } : prev
                      )
                    }
                    className={`ui-btn ui-btn-sm ${
                      active ? "theme-accent-bg" : "ui-btn-secondary opacity-75 hover:opacity-100"
                    }`}
                  >
                    {sectionNum ? (
                      <span className="px-1.5 py-0.5 rounded bg-black/25 font-mono text-[10px] font-black tabular-nums-strict">
                        {sectionNum}.
                      </span>
                    ) : (
                      <span
                        className={`w-2 h-2 rounded-full ${
                          active ? "bg-white" : "bg-current opacity-40"
                        }`}
                      />
                    )}
                    {toggle.label}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 relative z-10">
            <div className="squircle-card interactive-card p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs theme-text-muted mb-2">
                <span className="font-mono uppercase">Chamados no mês</span>
                <SuperellipseTile size="sm" tone="accent">
                  <IconGlpiService className="w-5 h-5" />
                </SuperellipseTile>
              </div>
              <div className="text-3xl font-black tabular-nums-strict">
                {auditData.glpi_summary?.total_resolved ?? 0}
                <span className="text-sm font-normal theme-text-muted">
                  {" "}
                  / {auditData.glpi_summary?.total_opened ?? 0} resolvidos
                </span>
              </div>
            </div>

            <div className="squircle-card interactive-card p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs theme-text-muted mb-2">
                <span className="font-mono uppercase">Licenças Bitdefender</span>
                <SuperellipseTile size="sm" tone="emerald">
                  <IconBitdefenderShield className="w-5 h-5" />
                </SuperellipseTile>
              </div>
              <div>
                <div className="text-3xl font-black text-emerald-500 tabular-nums-strict">
                  {auditData.bitdefender_summary
                    ? `${
                        auditData.bitdefender_summary.used_seats ??
                        auditData.bitdefender_summary.managed_endpoints
                      } / ${
                        auditData.bitdefender_summary.total_seats ??
                        auditData.bitdefender_summary.total_endpoints
                      }`
                    : "N/A"}
                </div>
                <div className="text-[11px] theme-text-muted mt-1 tabular-nums-strict">
                  {auditData.bitdefender_summary
                    ? `Validade: ${
                        auditData.bitdefender_summary.expiration_date || "Não informada"
                      } • Bloqueios: ${auditData.bitdefender_summary.total_blocked_events ?? 0}`
                    : "Sem vínculo no Bitdefender"}
                </div>
              </div>
            </div>

            <div className="squircle-card interactive-card p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs theme-text-muted mb-2">
                <span className="font-mono uppercase">Saúde dos Backups</span>
                <SuperellipseTile size="sm" tone="sky">
                  <IconBackupVault className="w-5 h-5" />
                </SuperellipseTile>
              </div>
              <div>
                <div className="text-3xl font-black tabular-nums-strict">
                  {auditData.backup_summary && backupChannels.length > 0
                    ? `${auditData.backup_summary.overall_sla_percent ?? 100}%`
                    : "N/A"}
                </div>
                <div className="text-[11px] theme-text-muted mt-1 tabular-nums-strict">
                  {auditData.backup_summary
                    ? `${backupChannels.length} rotinas monitoradas`
                    : "Sem vínculo no Zabbix"}
                </div>
              </div>
            </div>

            <div className="squircle-card interactive-card p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs theme-text-muted mb-2">
                <span className="font-mono uppercase">Máquinas e Servidores</span>
                <SuperellipseTile size="sm" tone="accent">
                  <Cpu className="w-5 h-5 theme-accent-text" />
                </SuperellipseTile>
              </div>
              <div>
                <div className="text-3xl font-black tabular-nums-strict">
                  {auditData.unified_assets?.length ?? 0}
                </div>
                <div className="text-[11px] theme-text-muted mt-1">
                  Inventário GLPI + Bitdefender
                </div>
              </div>
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "all", label: "Tudo", icon: LayoutGrid },
              { id: "executive", label: "Resumo, CNJ e Óbito", icon: FileText },
              { id: "backups", label: "Backups e Discos", icon: HardDrive },
              {
                id: "assets",
                label: `Máquinas (${auditData.unified_assets?.length ?? 0})`,
                icon: Monitor,
              },
            ].map((sub) => {
              const IconComp = sub.icon;
              const active = auditSubView === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() =>
                    setAuditSubView(sub.id as "all" | "executive" | "backups" | "assets")
                  }
                  className={`ui-btn ui-btn-sm ${active ? "theme-accent-bg" : "ui-btn-secondary"}`}
                >
                  <IconComp className="w-3.5 h-3.5" />
                  {sub.label}
                </button>
              );
            })}
          </div>

          {(auditSubView === "all" || auditSubView === "executive") && (
            <div className="grid xl:grid-cols-12 gap-5 items-stretch">
              <div
                className={`squircle-card p-6 flex flex-col h-full gap-3 ${
                  (auditData.show_provimento_cnj && auditData.provimento_cnj?.has_project) ||
                  (auditData.show_plantao_obito && plantaoObitoList.length > 0)
                    ? "xl:col-span-7"
                    : "xl:col-span-12"
                }`}
              >
                <label className="block text-xs font-mono uppercase tracking-wider theme-accent-text">
                  Resumo para o cliente (editável)
                </label>
                <textarea
                  data-lenis-prevent
                  rows={6}
                  value={auditData.executive_summary || ""}
                  onChange={(e) =>
                    onChangeAuditData((prev) =>
                      prev ? { ...prev, executive_summary: e.target.value } : prev
                    )
                  }
                  className="w-full flex-1 min-h-[180px] theme-input rounded-xl p-4 text-sm leading-relaxed"
                />
              </div>

              {((auditData.show_provimento_cnj && auditData.provimento_cnj?.has_project) ||
                (auditData.show_plantao_obito && plantaoObitoList.length > 0)) && (
                <div className="xl:col-span-5 space-y-5">
                  {auditData.show_provimento_cnj && auditData.provimento_cnj?.has_project && (
                    <div className="squircle-card p-6 space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <span className="text-[11px] font-mono theme-accent-text uppercase tabular-nums-strict">
                            Provimento CNJ • Chamado #{auditData.provimento_cnj.ticket_id}
                          </span>
                          <h3 className="text-sm font-bold">
                            {auditData.provimento_cnj.project_title}
                          </h3>
                        </div>
                        <span className="text-2xl font-black theme-accent-text shrink-0 tabular-nums-strict">
                          {auditData.provimento_cnj.progress_percent}%
                        </span>
                      </div>
                      <div
                        data-lenis-prevent
                        className="space-y-2 max-h-64 overflow-y-auto overscroll-contain pr-1"
                      >
                        {cnjTasks.map((task) => {
                          const doneDate = formatTaskDayMonth(task.completed_date || task.date);
                          return (
                            <div
                              key={task.id}
                              className="flex items-center justify-between gap-2 p-2.5 rounded-xl theme-pill text-xs"
                            >
                              <span className="leading-snug">{task.title}</span>
                              <span
                                className={`inline-flex items-center gap-1.5 font-semibold shrink-0 tabular-nums-strict ${
                                  task.completed ? "text-emerald-500" : "text-amber-500"
                                }`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {task.completed ? (
                                  <>
                                    <span>Concluída</span>
                                    {doneDate && (
                                      <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 font-mono text-[10px]">
                                        {doneDate}
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  "Em andamento"
                                )}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {auditData.show_plantao_obito && plantaoObitoList.length > 0 && (
                    <div className="squircle-card p-6 space-y-4">
                      <div className="flex items-center gap-2">
                        <HeartPulse className="w-4 h-4 theme-accent-text" />
                        <h3 className="text-xs font-bold uppercase tracking-wider tabular-nums-strict">
                          Plantão do Óbito ({plantaoObitoList.length})
                        </h3>
                      </div>

                      <div className="space-y-3">
                        {plantaoObitoList.map((po) => (
                          <div
                            key={po.ticket_id}
                            className="p-3.5 rounded-2xl theme-pill space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold">
                                #{po.ticket_id} — {po.title}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-500 text-[10px] font-bold uppercase">
                                {po.status}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono theme-text-muted tabular-nums-strict">
                              {po.opened_at} → {po.closed_at} • {po.technician}
                            </div>
                            <div className="text-xs leading-relaxed opacity-90">
                              {po.validation_text}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {(auditSubView === "all" || auditSubView === "backups") &&
            auditData.show_backups &&
            auditData.backup_summary &&
            backupChannels.length > 0 && (
              <section className="squircle-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <HardDrive className="w-4 h-4 theme-accent-text" />
                    <h3 className="text-sm font-bold uppercase tracking-wider">
                      Backups e Discos ({auditData.backup_summary.host_slug})
                    </h3>
                  </div>
                  <span className="text-xs font-mono theme-accent-text font-bold tabular-nums-strict">
                    Taxa de sucesso: {auditData.backup_summary.overall_sla_percent}%
                  </span>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
                  {backupChannels.map((ch) => (
                    <div
                      key={ch.channel}
                      className={`p-3.5 rounded-xl border ${
                        ch.is_healthy
                          ? "bg-emerald-500/15 border-emerald-500/35"
                          : "bg-red-500/15 border-red-500/35"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold truncate">{ch.channel}</span>
                        <span
                          className={`text-[11px] font-extrabold uppercase ${
                            ch.is_healthy ? "text-emerald-500" : "text-red-500"
                          }`}
                        >
                          {ch.status}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono theme-text-muted tabular-nums-strict">
                        <span>Mês: {ch.sla_30d_percent}%</span>
                        <span>{ch.last_check}</span>
                      </div>
                      {ch.timeline && ch.timeline.length > 0 && (
                        <div className="mt-2.5 flex items-center gap-1">
                          {ch.timeline.map((t) => (
                            <span
                              key={t.date}
                              title={`${t.date}: ${t.ok ? "OK" : "Falha"}`}
                              className={`h-2 flex-1 rounded-sm ${
                                t.ok ? "bg-emerald-500" : "bg-red-500"
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {(auditData.backup_summary.disk_usage?.length ?? 0) > 0 && (
                  <div
                    className="pt-3 border-t space-y-2"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div className="text-[11px] font-mono uppercase tracking-wider theme-text-muted">
                      Uso de espaço em disco (%)
                    </div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                      {(auditData.backup_summary.disk_usage ?? []).map((d) => {
                        const isCloudOrNas =
                          d.volume.toLowerCase().includes("replica") ||
                          d.volume.toLowerCase().includes("nuvem") ||
                          d.volume.toLowerCase().includes("storage") ||
                          d.volume.toLowerCase().includes("b2");
                        return (
                          <div key={d.volume} className="p-2.5 rounded-xl theme-pill space-y-1.5">
                            <div className="flex items-center justify-between text-xs font-semibold gap-2">
                              <span className="flex items-center gap-2 truncate">
                                {isCloudOrNas ? (
                                  <CloudStorageNasIcon className="w-4 h-4 theme-accent-text shrink-0" />
                                ) : (
                                  <ExternalBackupDriveIcon className="w-4 h-4 theme-accent-text shrink-0" />
                                )}
                                <span className="truncate">{d.volume}</span>
                              </span>
                              <span className="font-mono shrink-0 tabular-nums-strict">
                                {d.used_percent}%
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-current/10 overflow-hidden">
                              <div
                                style={{ width: `${Math.min(d.used_percent, 100)}%` }}
                                className={`h-full rounded-full ${
                                  d.used_percent >= 90
                                    ? "bg-red-500"
                                    : d.used_percent >= 80
                                      ? "bg-amber-500"
                                      : "bg-emerald-500"
                                }`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            )}

          {(auditSubView === "all" || auditSubView === "assets") &&
            (auditData.show_glpi_inventory || auditData.show_bitdefender) &&
            (auditData.unified_assets?.length ?? 0) > 0 && (
              <section className="squircle-card p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <Cpu className="w-5 h-5 theme-accent-text shrink-0" />
                    <div>
                      <h3 className="text-sm font-bold uppercase tracking-wider tabular-nums-strict">
                        Máquinas e Proteção ({filteredUnifiedAssets.length} de{" "}
                        {auditData.unified_assets.length})
                      </h3>
                      <p className="text-[11px] theme-text-muted">
                        Computadores e servidores cruzados com o status do Bitdefender.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                    <div className="relative flex-1 sm:flex-initial">
                      <Search className="w-4 h-4 theme-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={assetSearch}
                        onChange={(e) => setAssetSearch(e.target.value)}
                        placeholder="Buscar por nome, IP, CPU ou sistema..."
                        className="ui-control !pl-10 w-full sm:w-72"
                      />
                    </div>

                    <div className="flex items-center gap-1 p-1 rounded-xl theme-pill">
                      {[
                        { id: "all", label: "Todos" },
                        { id: "protected", label: "Protegidos" },
                        { id: "blocked", label: "Com alertas" },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() =>
                            setAssetStatusFilter(f.id as "all" | "protected" | "blocked")
                          }
                          className={`ui-btn ui-btn-sm ${
                            assetStatusFilter === f.id
                              ? "theme-accent-bg"
                              : "theme-text-muted hover:opacity-85"
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:hidden">
                  {filteredUnifiedAssets.map((asset) => {
                    const serverType = isServerAsset(asset.hostname, asset.os);
                    return (
                      <div
                        key={`card-${asset.hostname}-${asset.endpoint_id}`}
                        className="p-4 rounded-2xl theme-pill interactive-card space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {serverType ? (
                              <Server className="w-4 h-4 theme-accent-text shrink-0" />
                            ) : (
                              <Monitor className="w-4 h-4 theme-accent-text shrink-0" />
                            )}
                            <div>
                              <div className="text-xs font-bold">{asset.hostname}</div>
                              <div className="text-[10px] font-mono theme-text-muted tabular-nums-strict">
                                IP: {asset.ip} • ID: {asset.endpoint_id.slice(0, 10)}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              asset.is_protected
                                ? "bg-emerald-500/20 text-emerald-500"
                                : "bg-amber-500/20 text-amber-500"
                            }`}
                          >
                            {asset.remediation_status}
                          </span>
                        </div>

                        <div
                          className="text-[11px] theme-text-muted space-y-1 pt-1.5 border-t"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          <div>
                            <strong>CPU:</strong> {asset.cpu}
                          </div>
                          <div className="flex items-center justify-between tabular-nums-strict">
                            <span>
                              <strong>RAM:</strong>{" "}
                              <span className="theme-accent-text font-mono font-bold">
                                {asset.ram}
                              </span>
                            </span>
                            <span>
                              <strong>Bloqueios:</strong> {asset.blocked_count}
                            </span>
                          </div>
                          <div>
                            <strong>Sistema:</strong> {asset.os}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead
                      className="border-b theme-text-muted font-mono text-[10px] uppercase"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <tr>
                        <th className="py-3 pr-4">Máquina</th>
                        <th className="py-3 pr-4">IP</th>
                        <th className="py-3 pr-4">Processador</th>
                        <th className="py-3 pr-4">Memória</th>
                        <th className="py-3 pr-4">Vídeo</th>
                        <th className="py-3 pr-4">Sistema</th>
                        <th className="py-3 pr-4 text-center">Bloqueios</th>
                        <th className="py-3">Proteção</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-current/10">
                      {filteredUnifiedAssets.map((asset) => {
                        const serverType = isServerAsset(asset.hostname, asset.os);
                        return (
                          <tr
                            key={`${asset.hostname}-${asset.endpoint_id}`}
                            className="hover:bg-[var(--bg-hover)] transition-colors"
                          >
                            <td className="py-3 pr-4 whitespace-nowrap">
                              <div className="flex items-center gap-2.5">
                                {serverType ? (
                                  <RackServerIcon className="w-4 h-4 theme-accent-text shrink-0" />
                                ) : (
                                  <WorkstationDesktopIcon className="w-4 h-4 theme-accent-text shrink-0" />
                                )}
                                <div>
                                  <div className="font-bold">{asset.hostname}</div>
                                  <div className="text-[10px] font-mono theme-text-muted tabular-nums-strict">
                                    ID: {asset.endpoint_id.slice(0, 10)}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 pr-4 font-mono text-xs whitespace-nowrap tabular-nums-strict">
                              {asset.ip}
                            </td>
                            <td className="py-3 pr-4 theme-text-muted max-w-[260px]">
                              {asset.cpu !== "-" ? (
                                asset.cpu
                              ) : (
                                <span className="italic opacity-70">Sem dados no GLPI</span>
                              )}
                            </td>
                            <td className="py-3 pr-4 whitespace-nowrap tabular-nums-strict">
                              {asset.ram !== "-" ? (
                                <span className="px-2 py-0.5 rounded-md theme-pill theme-accent-text font-mono font-bold text-[11px]">
                                  {asset.ram}
                                </span>
                              ) : (
                                <span className="theme-text-muted">-</span>
                              )}
                            </td>
                            <td className="py-3 pr-4 theme-text-muted max-w-[200px]">
                              {asset.gpu !== "-" ? asset.gpu : "-"}
                            </td>
                            <td className="py-3 pr-4 theme-text-muted whitespace-nowrap">
                              {asset.os}
                            </td>
                            <td className="py-3 pr-4 text-center font-mono font-bold tabular-nums-strict">
                              {asset.blocked_count}
                            </td>
                            <td className="py-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                  asset.is_protected
                                    ? "bg-emerald-500/15 text-emerald-500"
                                    : "bg-amber-500/15 text-amber-500"
                                }`}
                              >
                                <EndpointAntivirusIcon className="w-3.5 h-3.5 shrink-0" />
                                <span>{asset.remediation_status}</span>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
        </motion.div>
      )}
    </motion.div>
  );
}