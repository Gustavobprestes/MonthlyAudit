import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Database,
  HardDrive,
  LayoutGrid,
  List,
  Mail,
  Pencil,
  Plus,
  Search,
  Shield,
  Smartphone,
  Ticket,
  Trash2,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { BitdefenderEntitiesModal } from "../../../components/BitdefenderEntitiesModal";
import { SendHistoryWhatsappModal } from "../../../components/SendHistoryWhatsappModal";
import {
  EmptyAuditStudioIllustration,
  WhatsAppIcon,
} from "../../../components/SoftlanSystemIcons";
import type { ToastTone } from "../../../components/ToastStack";
import { pageTransitionVariants } from "../../../lib/motion";
import type {
  ClientAccount,
  ClientMapping,
  DigisacStatus,
  ReportTemplate,
  WhatsappMessageTemplate,
} from "../../../types/audit";
import { normalizeSearch } from "../constants";

interface EcosystemsTabProps {
  clients: ClientMapping[];
  clientAccounts: ClientAccount[];
  templates?: ReportTemplate[];
  whatsappTemplates?: WhatsappMessageTemplate[];
  digisacStatus?: DigisacStatus | null;
  defaultMonth?: string;
  onOpenAudit: (clientId: string) => void;
  onOpenScheduleForClient: (clientId: string) => void;
  onOpenCreateAccountForClient: (client: ClientMapping) => void;
  onCreateClient: () => void;
  onEditClient: (client: ClientMapping) => void;
  onDeleteClient: (client: ClientMapping) => void;
  onClientUpdated?: (client: ClientMapping) => void;
  onNotify?: (msg: string, tone?: ToastTone) => void;
}

type EcoFilterMode = "all" | "cnj" | "with-holder" | "without-holder";

function getClientBitdefenderIds(c: ClientMapping): string[] {
  if (Array.isArray(c.bitdefender_company_ids) && c.bitdefender_company_ids.length > 0) {
    return c.bitdefender_company_ids.map((id) => id.trim()).filter(Boolean);
  }
  if (c.bitdefender_company_id && c.bitdefender_company_id.trim()) {
    return c.bitdefender_company_id
      .split(/[,;]/)
      .map((part) => part.trim())
      .filter(Boolean);
  }
  return [];
}

export function EcosystemsTab({
  clients,
  clientAccounts,
  templates = [],
  whatsappTemplates = [],
  digisacStatus = null,
  defaultMonth,
  onOpenAudit,
  onOpenScheduleForClient,
  onOpenCreateAccountForClient,
  onCreateClient,
  onEditClient,
  onDeleteClient,
  onClientUpdated,
  onNotify,
}: EcosystemsTabProps) {
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<EcoFilterMode>("all");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(25);
  const [whatsappClientTarget, setWhatsappClientTarget] = useState<ClientMapping | null>(null);
  const [bdModalClient, setBdModalClient] = useState<ClientMapping | null>(null);
  const [localOverrides, setLocalOverrides] = useState<Record<number, ClientMapping>>({});

  useEffect(() => {
    setLocalOverrides({});
  }, [clients]);

  const effectiveClients = useMemo(
    () => clients.map((c) => localOverrides[c.id] ?? c),
    [clients, localOverrides]
  );

  const accountById = useMemo(() => {
    const map = new Map<number, ClientAccount>();
    for (const acc of clientAccounts) {
      map.set(acc.id, acc);
    }
    return map;
  }, [clientAccounts]);

  const accountByGlpi = useMemo(() => {
    const map = new Map<number, ClientAccount>();
    for (const acc of clientAccounts) {
      if (acc.glpi_entity_id && !map.has(acc.glpi_entity_id)) {
        map.set(acc.glpi_entity_id, acc);
      }
    }
    return map;
  }, [clientAccounts]);

  const resolveAccount = (c: ClientMapping): ClientAccount | undefined => {
    if (c.client_account_id && accountById.has(c.client_account_id)) {
      return accountById.get(c.client_account_id);
    }
    return accountByGlpi.get(c.glpi_entity_id);
  };

  const filteredClients = useMemo(() => {
    const term = normalizeSearch(search);
    return effectiveClients.filter((c) => {
      const linked = resolveAccount(c);
      if (filterMode === "cnj" && !c.is_cartorio) return false;
      if (filterMode === "with-holder" && !linked) return false;
      if (filterMode === "without-holder" && linked) return false;

      if (!term) return true;
      const bdIds = getClientBitdefenderIds(c);
      const haystack = normalizeSearch(
        `${c.display_name} ${c.glpi_entity_id} ${bdIds.join(" ")} ${
          c.zabbix_host_slug || ""
        } ${linked?.holder_name || ""} ${linked?.cns_code || ""} ${(linked?.emails || []).join(" ")} ${
          (linked?.whatsapp_numbers || []).join(" ")
        }`
      );
      return term.split(/\s+/).every((token) => haystack.includes(token));
    });
  }, [effectiveClients, search, filterMode, accountById, accountByGlpi]);

  useEffect(() => {
    setPage(1);
  }, [search, filterMode, viewMode, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredClients.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginatedClients = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredClients.slice(start, start + pageSize);
  }, [filteredClients, currentPage, pageSize]);

  const totalCnj = useMemo(
    () => effectiveClients.filter((c) => c.is_cartorio).length,
    [effectiveClients]
  );
  const totalWithHolder = useMemo(
    () => effectiveClients.filter((c) => Boolean(resolveAccount(c))).length,
    [effectiveClients, accountById, accountByGlpi]
  );

  const enrichedWhatsappClient = useMemo(() => {
    if (!whatsappClientTarget) return null;
    const acc = resolveAccount(whatsappClientTarget);
    return acc ? { ...whatsappClientTarget, client_account: acc } : whatsappClientTarget;
  }, [whatsappClientTarget, accountById, accountByGlpi]);

  const handleBitdefenderEntitiesSaved = (updated: ClientMapping) => {
    setLocalOverrides((prev) => ({ ...prev, [updated.id]: updated }));
    onClientUpdated?.(updated);
  };

  return (
    <>
      <motion.div
        key="tab-ecosystems"
        variants={pageTransitionVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        className="space-y-5 w-full"
      >
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="squircle-card scroll-card interactive-card p-4 sm:p-5">
            <div className="text-[10px] font-mono uppercase tracking-wider theme-text-muted">
              Total de Ecossistemas
            </div>
            <div className="text-2xl sm:text-3xl font-black tabular-nums-strict theme-accent-text mt-1">
              {effectiveClients.length}
            </div>
          </div>

          <div className="squircle-card scroll-card interactive-card p-4 sm:p-5">
            <div className="text-[10px] font-mono uppercase tracking-wider theme-text-muted">
              Serventias CNJ
            </div>
            <div className="text-2xl sm:text-3xl font-black tabular-nums-strict mt-1">
              {totalCnj}
            </div>
          </div>

          <div className="squircle-card scroll-card interactive-card p-4 sm:p-5">
            <div className="text-[10px] font-mono uppercase tracking-wider theme-text-muted">
              Com Titular Vinculado
            </div>
            <div className="text-2xl sm:text-3xl font-black tabular-nums-strict text-emerald-500 mt-1">
              {totalWithHolder}
            </div>
          </div>

          <div className="squircle-card scroll-card interactive-card p-4 sm:p-5">
            <div className="text-[10px] font-mono uppercase tracking-wider theme-text-muted">
              Pendentes de Titular
            </div>
            <div className="text-2xl sm:text-3xl font-black tabular-nums-strict text-amber-400 mt-1">
              {Math.max(0, effectiveClients.length - totalWithHolder)}
            </div>
          </div>
        </section>

        <section className="squircle-card scroll-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Database className="w-5 h-5 theme-accent-text shrink-0" />
              <div>
                <h2 className="text-lg font-bold">
                  Ecossistemas ({filteredClients.length} de {effectiveClients.length})
                </h2>
                <p className="text-xs theme-text-muted">
                  Vínculos unificados entre GLPI, Bitdefender (suporte a múltiplas entidades), Zabbix
                  e Titular da Serventia.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-4 h-4 theme-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar cliente, titular, CNS, WhatsApp, ID..."
                  className="ui-control !pl-10 w-full sm:w-72"
                />
              </div>

              <div className="flex items-center gap-1 p-1 rounded-xl theme-pill">
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  className={`ui-btn ui-btn-sm px-2.5 ${
                    viewMode === "table" ? "theme-accent-bg" : "theme-text-muted"
                  }`}
                >
                  <List className="w-4 h-4" />
                  Tabela
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  className={`ui-btn ui-btn-sm px-2.5 ${
                    viewMode === "grid" ? "theme-accent-bg" : "theme-text-muted"
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                  Cards
                </button>
              </div>

              <button type="button" onClick={onCreateClient} className="ui-btn theme-accent-bg">
                <Plus className="w-4 h-4" />
                Novo Ecossistema
              </button>
            </div>
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all", label: "Todos" },
                  { id: "cnj", label: "Serventias CNJ" },
                  { id: "with-holder", label: "Com Titular" },
                  { id: "without-holder", label: "Sem Titular" },
                ] as { id: EcoFilterMode; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterMode(f.id)}
                  className={`ui-btn ui-btn-sm ${
                    filterMode === f.id ? "theme-accent-bg" : "ui-btn-secondary"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs font-mono theme-text-muted">
              <span>Exibir:</span>
              {[25, 50, 100].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPageSize(sz)}
                  className={`ui-btn ui-btn-sm px-2.5 py-1 rounded-lg cursor-pointer transition ${
                    pageSize === sz ? "theme-accent-bg font-bold" : "ui-btn-secondary"
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          {filteredClients.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <EmptyAuditStudioIllustration />
              <p className="text-sm theme-text-muted">
                Nenhum ecossistema encontrado com os filtros atuais.
              </p>
            </div>
          ) : viewMode === "table" ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead
                  className="border-b theme-text-muted font-mono text-[10px] uppercase"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <tr>
                    <th className="py-3 pr-4">Cliente / Serventia</th>
                    <th className="py-3 pr-4">Titular &amp; Contatos</th>
                    <th className="py-3 pr-4">GLPI</th>
                    <th className="py-3 pr-4">Bitdefender</th>
                    <th className="py-3 pr-4">Zabbix</th>
                    <th className="py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-current/10">
                  {paginatedClients.map((c) => {
                    const linked = resolveAccount(c);
                    const bdIds = getClientBitdefenderIds(c);
                    return (
                      <tr key={c.id} className="hover:bg-[var(--bg-hover)] transition-colors">
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2">
                            <span className="font-bold">{c.display_name}</span>
                            {c.is_cartorio && (
                              <span className="px-2 py-0.5 rounded-full theme-pill theme-accent-text text-[9px] font-bold uppercase shrink-0">
                                CNJ
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 pr-4 max-w-[270px]">
                          {linked ? (
                            <div className="space-y-0.5">
                              <div className="font-semibold flex items-center gap-1.5 truncate">
                                <UserCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                <span className="truncate">{linked.holder_name}</span>
                              </div>
                              {linked.whatsapp_numbers && linked.whatsapp_numbers.length > 0 && (
                                <div className="text-[10px] font-mono text-emerald-400 truncate flex items-center gap-1">
                                  <Smartphone className="w-3 h-3 shrink-0" />
                                  {linked.whatsapp_numbers.join(", ")}
                                </div>
                              )}
                              <div className="text-[10px] font-mono theme-text-muted truncate">
                                {linked.emails.length > 0
                                  ? linked.emails.join(", ")
                                  : "Sem e-mail cadastrado"}
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onOpenCreateAccountForClient(c)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:underline cursor-pointer"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              Cadastrar Titular
                            </button>
                          )}
                        </td>

                        <td className="py-3 pr-4 font-mono whitespace-nowrap tabular-nums-strict">
                          #{c.glpi_entity_id}
                        </td>

                        <td className="py-3 pr-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setBdModalClient(c)}
                            title="Clique para vincular 1 ou mais entidades do Bitdefender"
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-mono text-[11px] transition cursor-pointer ${
                              bdIds.length > 0
                                ? "bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 font-semibold"
                                : "theme-pill theme-text-muted hover:text-[var(--text-primary)]"
                            }`}
                          >
                            <Shield className="w-3 h-3 shrink-0" />
                            {bdIds.length > 1
                              ? `${bdIds.length} entidades`
                              : bdIds.length === 1
                                ? "1 entidade"
                                : "+ Vincular"}
                          </button>
                        </td>

                        <td className="py-3 pr-4 font-mono whitespace-nowrap">
                          {c.zabbix_host_slug ? (
                            <span className="text-sky-400">{c.zabbix_host_slug}</span>
                          ) : (
                            <span className="theme-text-muted">—</span>
                          )}
                        </td>

                        <td className="py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenAudit(String(c.id))}
                              className="ui-btn ui-btn-sm theme-accent-bg"
                            >
                              Auditar
                            </button>
                            <button
                              type="button"
                              onClick={() => setWhatsappClientTarget(c)}
                              className="ui-btn ui-btn-sm ui-btn-secondary px-2.5 text-emerald-400"
                              title="Gerar e enviar relatório via WhatsApp (Digisac)"
                              aria-label="Enviar via WhatsApp"
                            >
                              <WhatsAppIcon size={14} className="text-emerald-500" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenScheduleForClient(String(c.id))}
                              className="ui-btn ui-btn-sm ui-btn-secondary px-2.5"
                              aria-label="Agendar envio"
                            >
                              <Mail className="w-3.5 h-3.5 theme-accent-text" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditClient(c)}
                              className="ui-btn ui-btn-sm ui-btn-secondary px-2.5"
                              aria-label="Editar ecossistema"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteClient(c)}
                              className="ui-btn ui-btn-sm ui-btn-secondary px-2.5 text-red-500"
                              aria-label="Excluir ecossistema"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
              {paginatedClients.map((c) => {
                const linked = resolveAccount(c);
                const bdIds = getClientBitdefenderIds(c);
                return (
                  <div
                    key={c.id}
                    className="scroll-card p-4 rounded-2xl theme-pill interactive-card flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold leading-snug">{c.display_name}</h3>
                        {c.is_cartorio && (
                          <span className="px-2 py-0.5 rounded-full theme-pill theme-accent-text text-[10px] font-bold uppercase shrink-0">
                            CNJ
                          </span>
                        )}
                      </div>

                      <div className="space-y-1 text-xs font-mono theme-text-muted tabular-nums-strict">
                        <div className="flex items-center gap-2">
                          <Ticket className="w-3.5 h-3.5 theme-accent-text shrink-0" />
                          <span>GLPI Entity: #{c.glpi_entity_id}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Shield className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <button
                            type="button"
                            onClick={() => setBdModalClient(c)}
                            className="truncate text-left hover:underline cursor-pointer text-emerald-500 font-semibold"
                            title="Gerenciar entidades Bitdefender"
                          >
                            Bitdefender:{" "}
                            {bdIds.length > 1
                              ? `${bdIds.length} entidades`
                              : bdIds.length === 1
                                ? "1 entidade (gerenciar)"
                                : "+ Vincular entidades"}
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          <HardDrive className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                          <span className="truncate">
                            Zabbix: {c.zabbix_host_slug || "Não vinculado"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 pt-0.5">
                          <UserCheck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          {linked ? (
                            <span className="truncate text-[var(--text-primary)]">
                              {linked.holder_name}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onOpenCreateAccountForClient(c)}
                              className="text-amber-400 hover:underline cursor-pointer"
                            >
                              + Vincular Titular
                            </button>
                          )}
                        </div>
                        {linked?.whatsapp_numbers && linked.whatsapp_numbers.length > 0 && (
                          <div className="flex items-center gap-2 text-emerald-400">
                            <Smartphone className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{linked.whatsapp_numbers[0]}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div
                      className="pt-3 border-t flex items-center justify-between"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenAudit(String(c.id))}
                        className="text-xs font-bold theme-accent-text hover:underline cursor-pointer"
                      >
                        Abrir no Estúdio →
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setWhatsappClientTarget(c)}
                          className="ui-btn ui-btn-sm ui-btn-secondary px-2 text-emerald-400"
                          title="Enviar via WhatsApp (Digisac)"
                          aria-label="Enviar via WhatsApp"
                        >
                          <WhatsAppIcon size={14} className="text-emerald-500" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenScheduleForClient(String(c.id))}
                          className="ui-btn ui-btn-sm ui-btn-secondary px-2"
                          aria-label="Agendar envio"
                        >
                          <Mail className="w-3.5 h-3.5 theme-accent-text" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditClient(c)}
                          className="ui-btn ui-btn-sm ui-btn-secondary px-2"
                          aria-label="Editar ecossistema"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteClient(c)}
                          className="ui-btn ui-btn-sm ui-btn-secondary px-2 text-red-500"
                          aria-label="Excluir ecossistema"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {totalPages > 1 && (
            <div
              className="pt-4 border-t flex flex-wrap items-center justify-between gap-3 text-xs font-mono"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <span className="theme-text-muted tabular-nums-strict">
                Página <strong>{currentPage}</strong> de <strong>{totalPages}</strong> (
                {filteredClients.length} registros)
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="ui-btn ui-btn-sm ui-btn-secondary"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="ui-btn ui-btn-sm ui-btn-secondary"
                >
                  Próxima
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </section>
      </motion.div>

      <BitdefenderEntitiesModal
        open={Boolean(bdModalClient)}
        client={bdModalClient}
        onClose={() => setBdModalClient(null)}
        onSaved={handleBitdefenderEntitiesSaved}
        onNotify={onNotify}
      />

      <SendHistoryWhatsappModal
        isOpen={Boolean(enrichedWhatsappClient)}
        onClose={() => setWhatsappClientTarget(null)}
        clientMapping={enrichedWhatsappClient}
        defaultMonth={defaultMonth}
        whatsappTemplates={whatsappTemplates}
        reportTemplates={templates}
        digisacStatus={digisacStatus}
        onSuccess={(msg) => onNotify?.(msg, "success")}
        onError={(err) => onNotify?.(err, "error")}
      />
    </>
  );
}