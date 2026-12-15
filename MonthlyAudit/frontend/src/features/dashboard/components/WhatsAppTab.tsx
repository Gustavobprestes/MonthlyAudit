import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { api } from "../../../lib/api";
import {
  AuditHistoryItem,
  ClientMapping,
  DigisacStatus,
  PdfLetterhead,
  ReportTemplate,
  WhatsappDispatchLog,
  WhatsappMessageTemplate,
} from "../../../types/audit";
import { WhatsAppIcon } from "../../../components/SoftlanSystemIcons";

interface Props {
  clients: ClientMapping[];
  history: AuditHistoryItem[];
  reportTemplates: ReportTemplate[];
  letterheads: PdfLetterhead[];
  whatsappTemplates: WhatsappMessageTemplate[];
  digisacStatus: DigisacStatus | null;
  onRefreshDigisac: () => Promise<void>;
  onNavigateTab: (tab: string) => void;
  onToast: (type: "success" | "error" | "info", message: string) => void;
}

function parsePhonesInput(raw: string): string[] {
  return raw
    .split(/[,;\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export const WhatsAppTab: React.FC<Props> = ({
  clients,
  history,
  reportTemplates,
  letterheads,
  whatsappTemplates,
  digisacStatus,
  onRefreshDigisac,
  onNavigateTab,
  onToast,
}) => {
  const [subView, setSubView] = useState<"dispatch" | "batch" | "logs">("dispatch");
  const [logs, setLogs] = useState<WhatsappDispatchLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const [sourceMode, setSourceMode] = useState<"history" | "collect">("history");
  const [selectedHistoryId, setSelectedHistoryId] = useState<number | "">("");
  const [selectedClientId, setSelectedClientId] = useState<number | "">("");
  const [referenceMonth, setReferenceMonth] = useState<string>(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().slice(0, 7);
  });
  const [selectedReportTplId, setSelectedReportTplId] = useState<number | "">("");
  const [selectedLetterheadId, setSelectedLetterheadId] = useState<number | "">("");
  const [selectedWhatsappTplId, setSelectedWhatsappTplId] = useState<number | "">("");
  const [selectedServiceId, setSelectedServiceId] = useState<string>("");
  const [customPhones, setCustomPhones] = useState<string[]>([]);
  const [phoneInput, setPhoneInput] = useState("");
  const [messageText, setMessageText] = useState("");
  const [sendingSingle, setSendingSingle] = useState(false);

  const [batchSearch, setBatchSearch] = useState("");
  const [batchMonth, setBatchMonth] = useState<string>(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().slice(0, 7);
  });
  const [batchSelectedIds, setBatchSelectedIds] = useState<number[]>([]);
  const [batchUseExistingHistory, setBatchUseExistingHistory] = useState(true);
  const [sendingBatch, setSendingBatch] = useState(false);

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const { data } = await api.get<WhatsappDispatchLog[]>("/whatsapp/logs");
      setLogs(data);
    } catch {
      onToast("error", "Não foi possível carregar o histórico de disparos WhatsApp.");
    } finally {
      setLoadingLogs(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  useEffect(() => {
    const defTpl = whatsappTemplates.find((t) => t.is_default) || whatsappTemplates[0];
    if (defTpl && !messageText) {
      setSelectedWhatsappTplId(defTpl.id);
      setMessageText(defTpl.message_body);
    }
    if (digisacStatus?.default_service_id && !selectedServiceId) {
      setSelectedServiceId(digisacStatus.default_service_id);
    } else if (digisacStatus?.services?.[0]?.id && !selectedServiceId) {
      setSelectedServiceId(digisacStatus.services[0].id);
    }
  }, [whatsappTemplates, digisacStatus, messageText, selectedServiceId]);

  const activeClientForPreview = useMemo(() => {
    if (sourceMode === "history" && selectedHistoryId) {
      const h = history.find((item) => item.id === Number(selectedHistoryId));
      return clients.find((c) => c.id === h?.client_mapping_id) || null;
    }
    if (sourceMode === "collect" && selectedClientId) {
      return clients.find((c) => c.id === Number(selectedClientId)) || null;
    }
    return null;
  }, [sourceMode, selectedHistoryId, selectedClientId, history, clients]);

  const holderPhones = useMemo(
    () => activeClientForPreview?.client_account?.whatsapp_numbers || [],
    [activeClientForPreview]
  );

  const activeHistoryItem = useMemo(
    () => (selectedHistoryId ? history.find((h) => h.id === Number(selectedHistoryId)) || null : null),
    [selectedHistoryId, history]
  );

  const resolvedPreview = useMemo(() => {
    const cName =
      activeHistoryItem?.client_display_name ||
      activeClientForPreview?.display_name ||
      "Cliente Exemplo";
    const hName =
      activeHistoryItem?.holder_name ||
      activeClientForPreview?.client_account?.holder_name ||
      cName;
    const comp = activeHistoryItem?.reference_month || referenceMonth || "2026-11";
    const hashStr = activeHistoryItem?.sha256_hash
      ? activeHistoryItem.sha256_hash.slice(0, 16)
      : "AUTO-SHA256";

    return (messageText || "")
      .replaceAll("{titular}", hName)
      .replaceAll("{cliente}", cName)
      .replaceAll("{competencia}", comp)
      .replaceAll("{hash}", hashStr);
  }, [messageText, activeHistoryItem, activeClientForPreview, referenceMonth]);

  const addPhonesFromInput = () => {
    const parsed = parsePhonesInput(phoneInput);
    if (parsed.length === 0) return;
    setCustomPhones((prev) => Array.from(new Set([...prev, ...parsed])));
    setPhoneInput("");
  };

  const handleSingleDispatch = async () => {
    if (!digisacStatus?.configured) {
      onToast("error", "Configure o Token do Digisac na aba Admin antes de disparar.");
      return;
    }

    const pendingFromInput = parsePhonesInput(phoneInput);
    const effectivePhones = Array.from(new Set([...customPhones, ...pendingFromInput]));

    if (pendingFromInput.length > 0) {
      setCustomPhones(effectivePhones);
      setPhoneInput("");
    }

    if (effectivePhones.length === 0) {
      onToast("error", "Informe pelo menos um número de WhatsApp de destino.");
      return;
    }

    setSendingSingle(true);
    try {
      if (sourceMode === "history") {
        if (!selectedHistoryId) {
          onToast("error", "Selecione um relatório salvo no histórico.");
          setSendingSingle(false);
          return;
        }
        await api.post(`/audit/history/${selectedHistoryId}/send-whatsapp`, {
          phones: effectivePhones,
          message_text: messageText,
          whatsapp_template_id: selectedWhatsappTplId || null,
          service_id: selectedServiceId || null,
        });
      } else {
        if (!selectedClientId) {
          onToast("error", "Selecione um ecossistema de cliente.");
          setSendingSingle(false);
          return;
        }
        await api.post("/whatsapp/send-collect", {
          client_mapping_id: Number(selectedClientId),
          reference_month: referenceMonth,
          phones: effectivePhones,
          message_text: messageText,
          whatsapp_template_id: selectedWhatsappTplId || null,
          report_template_id: selectedReportTplId || null,
          letterhead_id: selectedLetterheadId || null,
          service_id: selectedServiceId || null,
          save_to_history: true,
        });
      }
      onToast("success", "Relatório PDF enviado com sucesso pelo WhatsApp (sem abertura de ticket)!");
      await loadLogs();
    } catch (err: any) {
      onToast("error", err?.response?.data?.detail || "Falha ao enviar relatório pelo Digisac.");
    } finally {
      setSendingSingle(false);
    }
  };

  const batchEligibleClients = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    return clients.filter((c) => {
      if (!c.is_active) return false;
      if (!q) return true;
      return (
        c.display_name.toLowerCase().includes(q) ||
        (c.client_account?.holder_name || "").toLowerCase().includes(q)
      );
    });
  }, [clients, batchSearch]);

  const toggleBatchClient = (id: number) => {
    setBatchSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAllWithWhatsapp = () => {
    const ids = batchEligibleClients
      .filter((c) => (c.client_account?.whatsapp_numbers?.length || 0) > 0)
      .map((c) => c.id);
    setBatchSelectedIds(ids);
  };

  const handleBatchDispatch = async () => {
    if (!digisacStatus?.configured) {
      onToast("error", "Configure o Token do Digisac na aba Admin antes de disparar.");
      return;
    }
    if (batchSelectedIds.length === 0) {
      onToast("error", "Selecione pelo menos um cliente na lista.");
      return;
    }

    setSendingBatch(true);
    try {
      const items = batchSelectedIds.map((cid) => {
        const existingHist = batchUseExistingHistory
          ? history.find((h) => h.client_mapping_id === cid && h.reference_month === batchMonth)
          : undefined;
        return {
          client_mapping_id: cid,
          history_report_id: existingHist ? existingHist.id : null,
          phones: [],
        };
      });

      const { data } = await api.post("/whatsapp/send-batch", {
        items,
        reference_month: batchMonth,
        message_text: messageText,
        whatsapp_template_id: selectedWhatsappTplId || null,
        report_template_id: selectedReportTplId || null,
        letterhead_id: selectedLetterheadId || null,
        service_id: selectedServiceId || null,
      });

      onToast("success", data.message || "Disparo em lote enfileirado com sucesso!");
      setBatchSelectedIds([]);
      setSubView("logs");
      setTimeout(() => loadLogs(), 2500);
    } catch (err: any) {
      onToast("error", err?.response?.data?.detail || "Falha ao iniciar disparo em lote.");
    } finally {
      setSendingBatch(false);
    }
  };

  const sentCount = useMemo(() => logs.filter((l) => l.status === "sent").length, [logs]);
  const errorCount = useMemo(() => logs.filter((l) => l.status === "error").length, [logs]);

  const effectiveTargetCount = useMemo(
    () => new Set([...customPhones, ...parsePhonesInput(phoneInput)]).size,
    [customPhones, phoneInput]
  );

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-6 backdrop-blur-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <WhatsAppIcon size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-xl font-bold text-[var(--text-primary)]">
                  Central de Envios WhatsApp (Digisac)
                </h2>
                {digisacStatus?.configured ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Conectado ({digisacStatus.base_url})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    <AlertCircle className="w-3.5 h-3.5" />
                    Aguardando Vínculo no Admin
                  </span>
                )}
              </div>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                Envio direto de dossiês PDF com selo SHA-256 sem abertura de ticket na fila de suporte e com cadência segura anti-bloqueio.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {!digisacStatus?.configured && (
              <button
                type="button"
                onClick={() => onNavigateTab("admin")}
                className="ui-btn px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-200 text-xs font-semibold"
              >
                Configurar Digisac no Admin
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateTab("pdf-customization")}
              className="ui-btn px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)]"
            >
              Editar Modelos de Mensagem
            </button>
            <button
              type="button"
              onClick={() => {
                onRefreshDigisac();
                loadLogs();
              }}
              className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              title="Atualizar status e logs"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 mt-6 pt-4 border-t border-[var(--border-subtle)] overflow-x-auto">
          <button
            type="button"
            onClick={() => setSubView("dispatch")}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all ${
              subView === "dispatch"
                ? "bg-emerald-600 text-white shadow-md shadow-emerald-950/40"
                : "bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            Envio Individual
          </button>
          <button
            type="button"
            onClick={() => setSubView("batch")}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all ${
              subView === "batch"
                ? "bg-emerald-600 text-white shadow-md shadow-emerald-950/40"
                : "bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Disparo em Lote (Cadência Segura)
          </button>
          <button
            type="button"
            onClick={() => {
              setSubView("logs");
              loadLogs();
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all ${
              subView === "logs"
                ? "bg-emerald-600 text-white shadow-md shadow-emerald-950/40"
                : "bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Logs de Entrega ({sentCount} enviados{errorCount > 0 ? ` • ${errorCount} falhas` : ""})
          </button>
        </div>
      </div>

      {subView === "dispatch" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                1. Origem do Relatório & Destinatários
              </h3>
              <div className="inline-flex rounded-xl p-1 bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setSourceMode("history")}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                    sourceMode === "history"
                      ? "bg-emerald-600 text-white"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  Do Histórico
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode("collect")}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                    sourceMode === "collect"
                      ? "bg-emerald-600 text-white"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  Gerar na Hora
                </button>
              </div>
            </div>

            {sourceMode === "history" ? (
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Selecionar Relatório Auditado no Histórico
                </label>
                <select
                  value={selectedHistoryId}
                  onChange={(e) => setSelectedHistoryId(e.target.value ? Number(e.target.value) : "")}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                >
                  <option value="">-- Escolha um relatório do histórico --</option>
                  {history.map((h) => (
                    <option key={h.id} value={h.id}>
                      [{h.reference_month}] {h.client_display_name} — #{h.id} ({h.sha256_hash.slice(0, 10)})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                      Ecossistema / Cliente
                    </label>
                    <select
                      value={selectedClientId}
                      onChange={(e) => setSelectedClientId(e.target.value ? Number(e.target.value) : "")}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                    >
                      <option value="">-- Selecione o cliente --</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.display_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                      Competência
                    </label>
                    <input
                      type="month"
                      value={referenceMonth}
                      onChange={(e) => setReferenceMonth(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                      Modelo de PDF
                    </label>
                    <select
                      value={selectedReportTplId}
                      onChange={(e) => setSelectedReportTplId(e.target.value ? Number(e.target.value) : "")}
                      className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                    >
                      <option value="">Padrão do Ecossistema</option>
                      {reportTemplates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                      Papel Timbrado
                    </label>
                    <select
                      value={selectedLetterheadId}
                      onChange={(e) => setSelectedLetterheadId(e.target.value ? Number(e.target.value) : "")}
                      className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                    >
                      <option value="">Do Modelo / Sem Timbrado</option>
                      {letterheads.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Números de WhatsApp de Destino (envia somente para os listados abaixo)
                </label>
                <div className="flex items-center gap-2">
                  {holderPhones.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setCustomPhones((prev) => Array.from(new Set([...prev, ...holderPhones])))
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 hover:underline cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Preencher do titular ({holderPhones.length})
                    </button>
                  )}
                  {customPhones.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCustomPhones([])}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400 hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Limpar
                    </button>
                  )}
                </div>
              </div>

              {customPhones.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {customPhones.map((ph) => {
                    const isHolderNumber = holderPhones.includes(ph);
                    return (
                      <span
                        key={ph}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs border ${
                          isHolderNumber
                            ? "bg-amber-500/15 text-amber-200 border-amber-500/35"
                            : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        <span>{ph}</span>
                        <span className="text-[10px] opacity-80">
                          ({isHolderNumber ? "Titular" : "Avulso"})
                        </span>
                        <button
                          type="button"
                          onClick={() => setCustomPhones((prev) => prev.filter((p) => p !== ph))}
                          className="ml-1 hover:text-rose-300 cursor-pointer"
                          aria-label={`Remover ${ph}`}
                        >
                          ×
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Digite qualquer número: (41) 99988-7766 (ou vários separados por vírgula)"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addPhonesFromInput();
                    }
                  }}
                  className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                />
                <button
                  type="button"
                  onClick={addPhonesFromInput}
                  className="ui-btn px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)]"
                >
                  Incluir
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Modelo de Mensagem Padrão
                </label>
                <select
                  value={selectedWhatsappTplId}
                  onChange={(e) => {
                    const val = e.target.value ? Number(e.target.value) : "";
                    setSelectedWhatsappTplId(val);
                    const found = whatsappTemplates.find((t) => t.id === val);
                    if (found) setMessageText(found.message_body);
                  }}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                >
                  <option value="">Texto Livre</option>
                  {whatsappTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} {t.is_default ? "(Padrão)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              {digisacStatus?.services && digisacStatus.services.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    Conexão WhatsApp Digisac
                  </label>
                  <select
                    value={selectedServiceId}
                    onChange={(e) => setSelectedServiceId(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                  >
                    {digisacStatus.services.map((srv) => (
                      <option key={srv.id} value={srv.id}>
                        {srv.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Texto da Mensagem
              </label>
              <textarea
                rows={4}
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
              />
            </div>

            <button
              type="button"
              onClick={handleSingleDispatch}
              disabled={sendingSingle || !digisacStatus?.configured || effectiveTargetCount === 0}
              className="ui-btn w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40"
            >
              {sendingSingle ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Processando e Enviando PDF...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  {effectiveTargetCount > 0
                    ? `Enviar Relatório PDF para ${effectiveTargetCount} número(s)`
                    : "Informe um número para enviar"}
                </>
              )}
            </button>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Pré-visualização & Proteção Anti-Bloqueio
              </h3>

              <div className="p-4 rounded-2xl bg-[#0b141a] border border-emerald-500/25 space-y-3">
                <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#202c33] text-xs text-slate-200">
                  <Layers className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="truncate font-medium">
                    Auditoria_Mensal_Softlan_{activeClientForPreview?.display_name || "Cliente"}.pdf
                  </span>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs text-slate-100 leading-relaxed px-1">
                  {resolvedPreview}
                </pre>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)] space-y-2 text-xs text-[var(--text-secondary)]">
              <p className="font-semibold text-[var(--text-primary)]">Regras ativas neste disparo:</p>
              <ul className="list-disc pl-4 space-y-1">
                <li><strong>Sem abertura de ticket:</strong> flag <code>dontOpenTicket: true</code> ativa na API Digisac.</li>
                <li><strong>Destinatário explícito:</strong> o envio avulso dispara apenas para os números listados acima (sem envio oculto ao titular).</li>
                <li><strong>Auditoria registrada:</strong> log completo salvo com ID da mensagem Digisac.</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {subView === "batch" && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Disparo em Lote com Cadência Inteligente
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                O backend aplica um intervalo aleatório de <strong>12 a 22 segundos</strong> entre cada cliente para proteger o número corporativo contra bloqueios.
              </p>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <input
                type="month"
                value={batchMonth}
                onChange={(e) => setBatchMonth(e.target.value)}
                className="px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={selectAllWithWhatsapp}
                className="ui-btn px-3.5 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-xs font-semibold"
              >
                Selecionar Todos com WhatsApp
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-2.5" />
              <input
                type="text"
                placeholder="Filtrar cliente ou titular..."
                value={batchSearch}
                onChange={(e) => setBatchSearch(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
              />
            </div>

            <select
              value={selectedWhatsappTplId}
              onChange={(e) => {
                const val = e.target.value ? Number(e.target.value) : "";
                setSelectedWhatsappTplId(val);
                const found = whatsappTemplates.find((t) => t.id === val);
                if (found) setMessageText(found.message_body);
              }}
              className="px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
            >
              <option value="">Modelo de Mensagem Padrão</option>
              {whatsappTemplates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] cursor-pointer">
              <input
                type="checkbox"
                checked={batchUseExistingHistory}
                onChange={(e) => setBatchUseExistingHistory(e.target.checked)}
                className="rounded accent-emerald-500"
              />
              Reaproveitar PDF já gerado no Histórico para {batchMonth}
            </label>
          </div>

          <div className="max-h-96 overflow-y-auto rounded-xl border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
            {batchEligibleClients.map((c) => {
              const waList = c.client_account?.whatsapp_numbers || [];
              const hasWa = waList.length > 0;
              const checked = batchSelectedIds.includes(c.id);
              return (
                <label
                  key={c.id}
                  className={`flex items-center justify-between px-4 py-3 text-xs cursor-pointer transition-colors ${
                    checked ? "bg-emerald-500/10" : "hover:bg-[var(--bg-elevated)]/50"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      disabled={!hasWa}
                      checked={checked}
                      onChange={() => toggleBatchClient(c.id)}
                      className="rounded accent-emerald-500"
                    />
                    <div>
                      <p className="font-semibold text-[var(--text-primary)]">{c.display_name}</p>
                      <p className="text-[var(--text-secondary)]">
                        Titular: {c.client_account?.holder_name || "Não vinculado"}
                      </p>
                    </div>
                  </div>
                  <div>
                    {hasWa ? (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium">
                        {waList.join(" • ")}
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-rose-500/10 text-rose-300 border border-rose-500/20">
                        Sem WhatsApp cadastrado
                      </span>
                    )}
                  </div>
                </label>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-[var(--text-secondary)]">
              <strong>{batchSelectedIds.length}</strong> ecossistema(s) selecionado(s) para envio
            </span>
            <button
              type="button"
              onClick={handleBatchDispatch}
              disabled={sendingBatch || batchSelectedIds.length === 0 || !digisacStatus?.configured}
              className="ui-btn px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2"
            >
              {sendingBatch ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Enfileirando Lote...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Iniciar Disparo em Lote ({batchSelectedIds.length})
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {subView === "logs" && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Registro de Disparos WhatsApp (Últimos 250)
            </h3>
            <button
              type="button"
              onClick={loadLogs}
              disabled={loadingLogs}
              className="text-xs text-emerald-400 hover:underline flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? "animate-spin" : ""}`} />
              Atualizar
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 text-[var(--text-secondary)]">
                  <th className="py-3 px-4">Data / Hora</th>
                  <th className="py-3 px-4">Cliente / Competência</th>
                  <th className="py-3 px-4">Destinatário</th>
                  <th className="py-3 px-4">Origem</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-[var(--bg-elevated)]/30">
                    <td className="py-3 px-4 text-[var(--text-secondary)] whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString("pt-BR")}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[var(--text-primary)]">{log.client_name}</div>
                      <div className="text-[var(--text-muted)]">{log.reference_month} • {log.pdf_filename}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[var(--text-primary)]">{log.recipient_phone}</div>
                      {log.recipient_label && (
                        <div className="text-[var(--text-muted)]">{log.recipient_label}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 uppercase text-[11px] text-[var(--text-secondary)]">
                      {log.trigger_source}
                    </td>
                    <td className="py-3 px-4">
                      {log.status === "sent" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium">
                          <CheckCircle2 className="w-3 h-3" />
                          Enviado
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 font-medium"
                          title={log.error_detail || "Erro"}
                        >
                          <AlertCircle className="w-3 h-3" />
                          Falha
                        </span>
                      )}
                      {log.error_detail && (
                        <p className="text-[11px] text-rose-300 mt-1 max-w-xs truncate" title={log.error_detail}>
                          {log.error_detail}
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[var(--text-muted)]">
                      Nenhum disparo via WhatsApp registrado até o momento.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};