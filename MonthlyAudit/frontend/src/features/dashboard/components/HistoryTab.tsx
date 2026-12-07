import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Calendar, Mail, Search, Trash2, UserCheck } from "lucide-react";
import { MonthYearPicker } from "../../../components/MonthYearPicker";
import { SendHistoryWhatsappModal } from "../../../components/SendHistoryWhatsappModal";
import {
  CryptographicAuditSeal,
  EmptyHistoryVaultIllustration,
  WhatsAppIcon,
} from "../../../components/SoftlanSystemIcons";
import type { ToastTone } from "../../../components/ToastStack";
import { pageTransitionVariants } from "../../../lib/motion";
import { normalizeSearch } from "../constants";
import { SendHistoryEmailModal } from "./SendHistoryEmailModal";
import type {
  ClientAccount,
  ClientMapping,
  DigisacStatus,
  HistoryRecord,
  WhatsappMessageTemplate,
} from "../../../types/audit";

interface HistoryTabProps {
  history: HistoryRecord[];
  clients: ClientMapping[];
  clientAccounts: ClientAccount[];
  whatsappTemplates?: WhatsappMessageTemplate[];
  digisacStatus?: DigisacStatus | null;
  isAdmin: boolean;
  defaultMonth: string;
  onDeleteHistory: (item: HistoryRecord) => void;
  onNotify?: (msg: string, tone?: ToastTone) => void;
}

export function HistoryTab({
  history,
  clients,
  clientAccounts,
  whatsappTemplates = [],
  digisacStatus = null,
  isAdmin,
  defaultMonth,
  onDeleteHistory,
  onNotify,
}: HistoryTabProps) {
  const [historySearch, setHistorySearch] = useState("");
  const [historyMonthFilter, setHistoryMonthFilter] = useState("");
  const [emailTarget, setEmailTarget] = useState<HistoryRecord | null>(null);
  const [whatsappTarget, setWhatsappTarget] = useState<HistoryRecord | null>(null);

  const resolveHolderForClient = (clientMappingId: number): ClientAccount | null => {
    const client = clients.find((c) => c.id === clientMappingId);
    if (!client) return null;
    if (client.client_account_id) {
      const byId = clientAccounts.find((a) => a.id === client.client_account_id);
      if (byId) return byId;
    }
    return (
      clientAccounts.find((a) => a.glpi_entity_id === client.glpi_entity_id) || null
    );
  };

  const filteredHistory = useMemo(() => {
    const term = normalizeSearch(historySearch);
    return history.filter((item) => {
      if (historyMonthFilter && !item.reference_month.includes(historyMonthFilter.trim())) {
        return false;
      }
      if (!term) return true;
      const holder = resolveHolderForClient(item.client_mapping_id);
      const haystack = normalizeSearch(
        `${item.client_name} ${item.reference_month} ${item.template_name} ${item.sha256_hash} ${
          item.generated_by
        } ${holder?.holder_name || ""}`
      );
      return term.split(/\s+/).every((token) => haystack.includes(token));
    });
  }, [history, historySearch, historyMonthFilter, clients, clientAccounts]);

  const resolvedWhatsappClient = useMemo(() => {
    if (!whatsappTarget) return null;
    const cm = clients.find((c) => c.id === whatsappTarget.client_mapping_id) || null;
    if (!cm) return null;
    const holder = resolveHolderForClient(whatsappTarget.client_mapping_id);
    return holder ? { ...cm, client_account: holder } : cm;
  }, [whatsappTarget, clients, clientAccounts]);

  return (
    <>
      <motion.section
        key="tab-history"
        variants={pageTransitionVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        className="squircle-card p-5 sm:p-6 space-y-5 w-full"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold">Histórico Imutável de Relatórios Gerados</h2>
            <p className="text-xs theme-text-muted">
              Pesquise por cliente, titular, competência, modelo ou assinatura SHA-256.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-4 h-4 theme-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Pesquisar cliente, titular, hash ou autor..."
                className="ui-control !pl-10 w-full sm:w-72"
              />
            </div>

            <div className="w-full sm:w-52">
              {historyMonthFilter ? (
                <MonthYearPicker value={historyMonthFilter} onChange={setHistoryMonthFilter} />
              ) : (
                <button
                  type="button"
                  onClick={() => setHistoryMonthFilter(defaultMonth)}
                  className="w-full ui-control flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <span className="theme-text-muted truncate">Filtrar competência...</span>
                  <Calendar className="w-4 h-4 theme-accent-text shrink-0" />
                </button>
              )}
            </div>

            {(historySearch || historyMonthFilter) && (
              <button
                type="button"
                onClick={() => {
                  setHistorySearch("");
                  setHistoryMonthFilter("");
                }}
                className="ui-btn ui-btn-secondary"
              >
                Limpar
              </button>
            )}
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <EmptyHistoryVaultIllustration />
            <p className="text-sm theme-text-muted">
              Nenhum relatório encontrado para os critérios pesquisados.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredHistory.map((item) => {
              const holder = resolveHolderForClient(item.client_mapping_id);
              return (
                <div
                  key={item.id}
                  className="scroll-card interactive-card p-4 rounded-2xl theme-pill flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold">{item.client_name}</span>
                      {holder && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px] font-semibold">
                          <UserCheck className="w-3 h-3" />
                          {holder.holder_name}
                        </span>
                      )}
                    </div>
                    <div className="text-xs theme-text-muted font-mono tabular-nums-strict">
                      Competência: {item.reference_month} • Modelo: {item.template_name}
                    </div>
                    <CryptographicAuditSeal hash={item.sha256_hash} />
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setWhatsappTarget(item)}
                      className="ui-btn ui-btn-sm ui-btn-secondary text-emerald-400"
                      title="Enviar este PDF pelo WhatsApp (Digisac)"
                    >
                      <WhatsAppIcon size={14} className="text-emerald-500" />
                      WhatsApp
                    </button>

                    <button
                      type="button"
                      onClick={() => setEmailTarget(item)}
                      className="ui-btn ui-btn-sm ui-btn-secondary"
                      title="Enviar este PDF por e-mail via Gmail"
                    >
                      <Mail className="w-3.5 h-3.5 theme-accent-text" />
                      Enviar por E-mail
                    </button>

                    <a
                      href={`/api/v1/audit/history/${item.id}/reprint`}
                      className="ui-btn ui-btn-sm theme-accent-bg"
                    >
                      Baixar 2ª Via PDF
                    </a>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => onDeleteHistory(item)}
                        className="ui-btn ui-btn-sm ui-btn-secondary px-2.5 hover:bg-red-500/20 text-red-500"
                        title="Excluir relatório do histórico (Admin)"
                        aria-label="Excluir relatório do histórico"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </motion.section>

      <SendHistoryEmailModal
        record={emailTarget}
        clients={clients}
        clientAccounts={clientAccounts}
        onClose={() => setEmailTarget(null)}
        onSent={(msg) => onNotify?.(msg, "success")}
      />

      <SendHistoryWhatsappModal
        isOpen={Boolean(whatsappTarget)}
        onClose={() => setWhatsappTarget(null)}
        historyItem={
          whatsappTarget
            ? {
                id: whatsappTarget.id,
                client_mapping_id: whatsappTarget.client_mapping_id,
                client_display_name: whatsappTarget.client_name,
                holder_name:
                  resolveHolderForClient(whatsappTarget.client_mapping_id)?.holder_name || null,
                reference_month: whatsappTarget.reference_month,
                generated_by_email: whatsappTarget.generated_by,
                sha256_hash: whatsappTarget.sha256_hash,
                created_at: whatsappTarget.created_at || new Date().toISOString(),
              }
            : null
        }
        clientMapping={resolvedWhatsappClient}
        defaultMonth={defaultMonth}
        whatsappTemplates={whatsappTemplates}
        digisacStatus={digisacStatus}
        onSuccess={(msg) => onNotify?.(msg, "success")}
        onError={(err) => onNotify?.(err, "error")}
      />
    </>
  );
}