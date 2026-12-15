import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Loader2, Plus, Send, Smartphone, Trash2, X } from "lucide-react";
import { api } from "../lib/api";
import {
  AuditHistoryItem,
  ClientMapping,
  DigisacStatus,
  ReportTemplate,
  WhatsappMessageTemplate,
} from "../types/audit";
import { WhatsAppIcon } from "./SoftlanSystemIcons";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  historyItem?: AuditHistoryItem | null;
  clientMapping?: ClientMapping | null;
  defaultMonth?: string;
  whatsappTemplates: WhatsappMessageTemplate[];
  reportTemplates?: ReportTemplate[];
  digisacStatus: DigisacStatus | null;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export const SendHistoryWhatsappModal: React.FC<Props> = ({
  isOpen,
  onClose,
  historyItem,
  clientMapping,
  defaultMonth,
  whatsappTemplates,
  reportTemplates = [],
  digisacStatus,
  onSuccess,
  onError,
}) => {
  const [phones, setPhones] = useState<string[]>([]);
  const [newPhone, setNewPhone] = useState("");
  const [selectedWhatsappTplId, setSelectedWhatsappTplId] = useState<number | "">("");
  const [selectedReportTplId, setSelectedReportTplId] = useState<number | "">("");
  const [selectedServiceId, setSelectedServiceId] = useState<string>("");
  const [referenceMonth, setReferenceMonth] = useState<string>(defaultMonth || "");
  const [messageText, setMessageText] = useState("");
  const [sending, setSending] = useState(false);

  const clientName = historyItem?.client_display_name || clientMapping?.display_name || "Cliente";
  const holderName =
    historyItem?.holder_name ||
    clientMapping?.client_account?.holder_name ||
    clientName;

  useEffect(() => {
    if (!isOpen) return;

    const registeredPhones = clientMapping?.client_account?.whatsapp_numbers || [];
    setPhones([...registeredPhones]);
    setNewPhone("");
    setReferenceMonth(historyItem?.reference_month || defaultMonth || new Date().toISOString().slice(0, 7));
    setSelectedServiceId(digisacStatus?.default_service_id || digisacStatus?.services?.[0]?.id || "");
    setSelectedReportTplId(reportTemplates[0]?.id || "");

    const defaultTpl =
      whatsappTemplates.find((t) => t.is_default) || whatsappTemplates[0] || null;
    if (defaultTpl) {
      setSelectedWhatsappTplId(defaultTpl.id);
      setMessageText(defaultTpl.message_body);
    } else {
      setSelectedWhatsappTplId("");
      setMessageText(
        "Olá, *{titular}*! Segue em anexo o Relatório Executivo de Auditoria Técnica Mensal referente à competência *{competencia}* ({cliente}).\n\nAtenciosamente,\n*Equipe Softlan TI*"
      );
    }
  }, [isOpen, historyItem, clientMapping, defaultMonth, whatsappTemplates, reportTemplates, digisacStatus]);

  const handleSelectTemplate = (idVal: string) => {
    if (!idVal) {
      setSelectedWhatsappTplId("");
      return;
    }
    const numId = Number(idVal);
    setSelectedWhatsappTplId(numId);
    const found = whatsappTemplates.find((t) => t.id === numId);
    if (found) {
      setMessageText(found.message_body);
    }
  };

  const handleAddPhone = () => {
    const clean = newPhone.trim();
    if (!clean) return;
    if (!phones.includes(clean)) {
      setPhones((prev) => [...prev, clean]);
    }
    setNewPhone("");
  };

  const previewText = useMemo(() => {
    return (messageText || "")
      .replaceAll("{titular}", holderName)
      .replaceAll("{cliente}", clientName)
      .replaceAll("{competencia}", referenceMonth || "AAAA-MM")
      .replaceAll("{hash}", historyItem?.sha256_hash ? historyItem.sha256_hash.slice(0, 16) : "GERADO-NO-PDF");
  }, [messageText, holderName, clientName, referenceMonth, historyItem]);

  const handleSend = async () => {
    if (!digisacStatus?.configured) {
      onError("Integração Digisac não configurada. Configure o Token na aba Admin primeiro.");
      return;
    }
    if (phones.length === 0) {
      onError("Adicione ou selecione pelo menos um número de WhatsApp.");
      return;
    }

    setSending(true);
    try {
      if (historyItem) {
        await api.post(`/audit/history/${historyItem.id}/send-whatsapp`, {
          phones,
          message_text: messageText,
          whatsapp_template_id: selectedWhatsappTplId || null,
          service_id: selectedServiceId || null,
        });
      } else if (clientMapping) {
        await api.post("/whatsapp/send-collect", {
          client_mapping_id: clientMapping.id,
          reference_month: referenceMonth,
          phones,
          message_text: messageText,
          whatsapp_template_id: selectedWhatsappTplId || null,
          report_template_id: selectedReportTplId || null,
          service_id: selectedServiceId || null,
          save_to_history: true,
        });
      }
      onSuccess(`Relatório enviado via WhatsApp (Digisac) para ${phones.length} destinatário(s)!`);
      onClose();
    } catch (err: any) {
      const detail = err?.response?.data?.detail || "Falha ao enviar relatório via Digisac.";
      onError(detail);
    } finally {
      setSending(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            className="w-full max-w-2xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <WhatsAppIcon size={20} />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[var(--text-primary)]">
                    Enviar Relatório via WhatsApp (Digisac)
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {clientName} • {historyItem ? `Histórico #${historyItem.id} (${historyItem.reference_month})` : "Coleta e Disparo Direto"}
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
              {!digisacStatus?.configured && (
                <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300 text-xs">
                  A integração com o Digisac ainda não está ativa. Acesse a aba <strong>Admin</strong> para informar o Token de Acesso Pessoal.
                </div>
              )}

              {/* Competência e Modelo PDF caso seja disparo direto do Ecossistema */}
              {!historyItem && clientMapping && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                      Competência (AAAA-MM)
                    </label>
                    <input
                      type="month"
                      value={referenceMonth}
                      onChange={(e) => setReferenceMonth(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                      Modelo do Relatório PDF
                    </label>
                    <select
                      value={selectedReportTplId}
                      onChange={(e) => setSelectedReportTplId(e.target.value ? Number(e.target.value) : "")}
                      className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    >
                      <option value="">Padrão do Ecossistema</option>
                      {reportTemplates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Destinatários WhatsApp */}
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Números de WhatsApp Destinatários ({phones.length})
                </label>

                <div className="flex flex-wrap gap-2 mb-2.5">
                  {phones.map((ph) => (
                    <span
                      key={ph}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      {ph}
                      <button
                        type="button"
                        onClick={() => setPhones((prev) => prev.filter((item) => item !== ph))}
                        className="hover:text-rose-300 ml-1"
                        title="Remover número"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  {phones.length === 0 && (
                    <span className="text-xs text-[var(--text-muted)] italic">
                      Nenhum número vinculado ao titular. Adicione um número abaixo:
                    </span>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Ex: (41) 99988-7766"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddPhone();
                      }
                    }}
                    className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddPhone}
                    className="ui-btn px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Adicionar
                  </button>
                </div>
              </div>

              {/* Canal Digisac & Modelo de Mensagem */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    Modelo de Mensagem Padrão
                  </label>
                  <select
                    value={selectedWhatsappTplId}
                    onChange={(e) => handleSelectTemplate(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">Mensagem Personalizada</option>
                    {whatsappTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name} {tpl.is_default ? "(Padrão)" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                {digisacStatus?.services && digisacStatus.services.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                      Conexão WhatsApp (Digisac)
                    </label>
                    <select
                      value={selectedServiceId}
                      onChange={(e) => setSelectedServiceId(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-emerald-500"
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

              {/* Editor de Texto */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Legenda da Mensagem (enviada sem abrir ticket)
                  </label>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Variáveis: {"{titular}"}, {"{cliente}"}, {"{competencia}"}, {"{hash}"}
                  </span>
                </div>
                <textarea
                  rows={4}
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Prévia Resolvida */}
              <div className="p-3.5 rounded-xl bg-emerald-950/25 border border-emerald-500/20">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400 mb-1.5">
                  <Check className="w-3.5 h-3.5" />
                  Prévia da Mensagem no WhatsApp
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs text-[var(--text-primary)] leading-relaxed">
                  {previewText}
                </pre>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40">
              <button
                type="button"
                onClick={onClose}
                disabled={sending}
                className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSend}
                disabled={sending || !digisacStatus?.configured || phones.length === 0}
                className="ui-btn px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-emerald-900/30"
              >
                {sending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Enviando PDF via Digisac...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Disparar Agora ({phones.length})
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};