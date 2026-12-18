import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Shield,
  X,
} from "lucide-react";
import { normalizeSearch } from "../features/dashboard/constants";
import { apiFetch } from "../lib/api";
import { modalBackdropVariants, modalPanelVariants } from "../lib/motion";
import type { ClientMapping } from "../types/audit";
import type { ToastTone } from "./ToastStack";

interface BitdefenderCompanyOption {
  id: string;
  name: string;
}

interface DiscoveryResponse {
  bitdefender_companies?: BitdefenderCompanyOption[];
}

interface BitdefenderEntitiesModalProps {
  open: boolean;
  client: ClientMapping | null;
  onClose: () => void;
  onSaved: (updatedClient: ClientMapping) => void;
  onNotify?: (msg: string, tone?: ToastTone) => void;
}

function extractInitialCompanyIds(client: ClientMapping | null): string[] {
  if (!client) return [];
  if (Array.isArray(client.bitdefender_company_ids) && client.bitdefender_company_ids.length > 0) {
    return Array.from(new Set(client.bitdefender_company_ids.map((id) => id.trim()).filter(Boolean)));
  }
  if (client.bitdefender_company_id && client.bitdefender_company_id.trim()) {
    return Array.from(
      new Set(
        client.bitdefender_company_id
          .split(/[,;]/)
          .map((part) => part.trim())
          .filter(Boolean)
      )
    );
  }
  return [];
}

export function BitdefenderEntitiesModal({
  open,
  client,
  onClose,
  onSaved,
  onNotify,
}: BitdefenderEntitiesModalProps) {
  const [companies, setCompanies] = useState<BitdefenderCompanyOption[]>([]);
  const [loadingDiscovery, setLoadingDiscovery] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [manualId, setManualId] = useState("");
  const [saving, setSaving] = useState(false);

  const loadCompanies = async () => {
    setLoadingDiscovery(true);
    try {
      const data = await apiFetch<DiscoveryResponse>("/api/v1/integrations/discover");
      setCompanies(Array.isArray(data.bitdefender_companies) ? data.bitdefender_companies : []);
    } catch {
      onNotify?.(
        "Não foi possível listar as empresas do GravityZone automaticamente. Você ainda pode informar o ID manualmente.",
        "warning"
      );
    } finally {
      setLoadingDiscovery(false);
    }
  };

  useEffect(() => {
    if (!open || !client) return;
    setSelectedIds(extractInitialCompanyIds(client));
    setSearch("");
    setManualId("");
    if (companies.length === 0) {
      loadCompanies();
    }
  }, [open, client]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, saving, onClose]);

  const companyNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of companies) {
      map.set(item.id, item.name);
    }
    return map;
  }, [companies]);

  const filteredCompanies = useMemo(() => {
    const term = normalizeSearch(search);
    if (!term) return companies;
    return companies.filter((c) => {
      const haystack = normalizeSearch(`${c.name} ${c.id}`);
      return term.split(/\s+/).every((tok) => haystack.includes(tok));
    });
  }, [companies, search]);

  const toggleCompanyId = (companyId: string) => {
    setSelectedIds((prev) =>
      prev.includes(companyId) ? prev.filter((id) => id !== companyId) : [...prev, companyId]
    );
  };

  const handleAddManualId = () => {
    const cleaned = manualId.trim();
    if (!cleaned) return;
    if (!selectedIds.includes(cleaned)) {
      setSelectedIds((prev) => [...prev, cleaned]);
    }
    setManualId("");
  };

  const handleSave = async () => {
    if (!client || saving) return;
    setSaving(true);
    try {
      const updated = await apiFetch<ClientMapping>(`/api/v1/clients/${client.id}`, {
        method: "PUT",
        body: JSON.stringify({
          glpi_entity_id: client.glpi_entity_id,
          display_name: client.display_name,
          bitdefender_company_ids: selectedIds,
          zabbix_host_slug: client.zabbix_host_slug || null,
          is_cartorio: Boolean(client.is_cartorio),
          client_account_id: client.client_account_id ?? null,
        }),
      });
      onSaved({
        ...client,
        ...updated,
        bitdefender_company_ids: updated.bitdefender_company_ids ?? selectedIds,
        bitdefender_company_id:
          updated.bitdefender_company_id ?? (selectedIds[0] || null),
      });
      onNotify?.(
        selectedIds.length > 1
          ? `${selectedIds.length} entidades do Bitdefender vinculadas a "${client.display_name}"!`
          : selectedIds.length === 1
            ? `Entidade do Bitdefender vinculada a "${client.display_name}"!`
            : `Vínculo do Bitdefender removido de "${client.display_name}".`,
        "success"
      );
      onClose();
    } catch (err) {
      onNotify?.(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar as entidades do Bitdefender.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && client && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Vincular entidades do Bitdefender"
          data-lenis-prevent
          variants={modalBackdropVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) onClose();
          }}
          className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            data-lenis-prevent
            variants={modalPanelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: "var(--bg-surface-strong, var(--bg-surface))",
              borderColor: "var(--border-strong)",
            }}
            className="squircle-card w-full max-w-2xl border p-5 sm:p-6 shadow-2xl space-y-4 flex flex-col max-h-[88vh]"
          >
            <div
              className="flex items-start justify-between gap-3 pb-3 border-b shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="space-y-1 min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-500 font-semibold">
                  <Shield className="w-3.5 h-3.5 shrink-0" />
                  <span>Bitdefender GravityZone • Multi-Entidade</span>
                </div>
                <h3 className="text-base sm:text-lg font-bold truncate">
                  {client.display_name}
                </h3>
                <p className="text-xs theme-text-muted leading-relaxed">
                  Selecione uma ou mais entidades do Bitdefender para consolidar estações, licenças
                  e bloqueios no mesmo relatório (ex.: Notas + Protesto na mesma razão social).
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="w-8 h-8 rounded-xl theme-pill flex items-center justify-center theme-text-muted hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                aria-label="Fechar modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Chips das entidades atualmente selecionadas */}
            <div className="space-y-1.5 shrink-0">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">
                  Entidades selecionadas ({selectedIds.length})
                </span>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-[11px] text-red-400 hover:underline cursor-pointer"
                  >
                    Limpar seleção
                  </button>
                )}
              </div>

              {selectedIds.length === 0 ? (
                <div className="p-2.5 rounded-xl theme-pill text-xs theme-text-muted">
                  Nenhuma entidade selecionada para este cliente.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {selectedIds.map((cid) => {
                    const label = companyNameById.get(cid);
                    return (
                      <span
                        key={cid}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-xs font-medium"
                      >
                        <Shield className="w-3 h-3 text-emerald-500 shrink-0" />
                        <span className="truncate max-w-[240px]">
                          {label ? `${label}` : cid}
                        </span>
                        <span className="text-[10px] font-mono opacity-75">
                          ({cid.slice(0, 8)})
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleCompanyId(cid)}
                          className="ml-0.5 hover:text-red-400 cursor-pointer"
                          aria-label={`Remover entidade ${label || cid}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Busca + Atualização da lista GravityZone */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 theme-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filtrar empresas no Bitdefender GravityZone..."
                  className="ui-control !pl-10 w-full"
                />
              </div>
              <button
                type="button"
                onClick={loadCompanies}
                disabled={loadingDiscovery}
                className="ui-btn ui-btn-secondary"
                title="Recarregar lista do Bitdefender"
              >
                <RefreshCw className={`w-4 h-4 ${loadingDiscovery ? "animate-spin" : ""}`} />
                Atualizar
              </button>
            </div>

            {/* Lista rolável de empresas do GravityZone */}
            <div
              data-lenis-prevent
              className="flex-1 min-h-[180px] max-h-64 overflow-y-auto overscroll-contain rounded-xl border divide-y"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {loadingDiscovery ? (
                <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs theme-text-muted">
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
                  <span>Consultando entidades no Bitdefender GravityZone...</span>
                </div>
              ) : filteredCompanies.length === 0 ? (
                <div className="py-8 px-4 text-center text-xs theme-text-muted">
                  {companies.length === 0
                    ? "Nenhuma empresa retornada pela API do Bitdefender. Use o campo manual abaixo caso possua o Company ID."
                    : "Nenhuma empresa encontrada para o termo pesquisado."}
                </div>
              ) : (
                filteredCompanies.map((comp) => {
                  const checked = selectedIds.includes(comp.id);
                  return (
                    <button
                      key={comp.id}
                      type="button"
                      onClick={() => toggleCompanyId(comp.id)}
                      className="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 hover:bg-[var(--bg-hover)] transition cursor-pointer"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{comp.name}</div>
                        <div className="text-[10px] font-mono theme-text-muted truncate">
                          ID: {comp.id}
                        </div>
                      </div>

                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                          checked
                            ? "bg-emerald-500 border-emerald-500 text-white"
                            : "border-current/30"
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {/* Adição manual por ID (fallback) */}
            <div className="flex items-center gap-2 shrink-0">
              <input
                type="text"
                value={manualId}
                onChange={(e) => setManualId(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddManualId();
                  }
                }}
                placeholder="Adicionar Company ID manualmente (opcional)..."
                className="ui-control flex-1 font-mono text-xs"
              />
              <button
                type="button"
                onClick={handleAddManualId}
                disabled={!manualId.trim()}
                className="ui-btn ui-btn-secondary"
              >
                <Plus className="w-4 h-4" />
                Incluir ID
              </button>
            </div>

            {/* Rodapé */}
            <div
              className="pt-3 border-t flex items-center justify-end gap-2.5 shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="ui-btn ui-btn-secondary"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="ui-btn theme-accent-bg"
              >
                <Check className="w-4 h-4" />
                {saving ? "Salvando..." : "Salvar Entidades Bitdefender"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}