import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Mail, Send, UserCheck, X } from "lucide-react";
import { apiFetch } from "../../../lib/api";
import { modalBackdropVariants, modalPanelVariants } from "../../../lib/motion";
import type {
  ClientAccount,
  ClientMapping,
  HistoryRecord,
} from "../../../types/audit";

interface SendHistoryEmailModalProps {
  record: HistoryRecord | null;
  clients: ClientMapping[];
  clientAccounts: ClientAccount[];
  onClose: () => void;
  onSent: (msg: string) => void;
}

export function SendHistoryEmailModal({
  record,
  clients,
  clientAccounts,
  onClose,
  onSent,
}: SendHistoryEmailModalProps) {
  const [recipients, setRecipients] = useState("");
  const [ccRecipients, setCcRecipients] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [includeSignatureCard, setIncludeSignatureCard] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const linkedAccount = useMemo(() => {
    if (!record) return null;
    const client = clients.find((c) => c.id === record.client_mapping_id);
    if (!client) return null;
    if (client.client_account_id) {
      const byId = clientAccounts.find((a) => a.id === client.client_account_id);
      if (byId) return byId;
    }
    return (
      clientAccounts.find((a) => a.glpi_entity_id === client.glpi_entity_id) || null
    );
  }, [record, clients, clientAccounts]);

  useEffect(() => {
    if (!record) return;
    const autoEmails =
      linkedAccount && linkedAccount.emails.length > 0
        ? linkedAccount.emails.join(", ")
        : "";
    setRecipients(autoEmails);
    setCcRecipients("");
    setIncludeSignatureCard(true);
    setSubject(
      `Relatório Mensal de Auditoria TI — ${record.client_name} (${record.reference_month})`
    );
    const greeting = linkedAccount?.holder_name
      ? `Olá, ${linkedAccount.holder_name},`
      : "Olá,";
    setBody(
      `${greeting}\n\nSegue em anexo o Relatório Executivo de Auditoria, Segurança e Continuidade referente à competência ${record.reference_month} para ${record.client_name}.\n\nQualquer dúvida, nossa equipe de engenharia está à disposição.\n\nAtenciosamente,\nEquipe Softlan TI`
    );
    setError(null);
  }, [record, linkedAccount]);

  useEffect(() => {
    if (!record) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !sending) onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [record, sending, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!record || !recipients.trim()) return;

    setSending(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; recipients: string[] }>(
        `/api/v1/audit/history/${record.id}/send-email`,
        {
          method: "POST",
          body: JSON.stringify({
            recipients: recipients.trim(),
            cc_recipients: ccRecipients.trim() || null,
            subject: subject.trim(),
            body: body.trim(),
            include_signature_card: includeSignatureCard,
          }),
        }
      );
      onSent(`Relatório enviado com sucesso para ${res.recipients.join(", ")}!`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao enviar e-mail.");
    } finally {
      setSending(false);
    }
  };

  return (
    <AnimatePresence>
      {record && (
        <motion.div
          role="dialog"
          aria-modal="true"
          data-lenis-prevent
          variants={modalBackdropVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          onClick={(e) => {
            if (e.target === e.currentTarget && !sending) onClose();
          }}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            data-lenis-prevent
            variants={modalPanelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            style={{
              backgroundColor: "var(--bg-surface-strong)",
              borderColor: "var(--border-subtle)",
            }}
            className="w-full max-w-xl max-h-[90svh] overflow-y-auto overscroll-contain rounded-3xl border shadow-2xl p-6 space-y-4 theme-text-primary"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Mail className="w-5 h-5 theme-accent-text shrink-0" />
                <div>
                  <h3 className="text-sm font-bold">Enviar PDF do Histórico via Gmail</h3>
                  <p className="text-[11px] font-mono theme-text-muted">
                    {record.client_name} • {record.reference_month}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={sending}
                className="h-9 w-9 flex items-center justify-center rounded-xl theme-nav-inactive cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {linkedAccount && (
              <div className="p-3 rounded-2xl theme-pill flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <UserCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span className="truncate">
                    Titular: <strong>{linkedAccount.holder_name}</strong>
                    {linkedAccount.cns_code ? ` • CNS ${linkedAccount.cns_code}` : ""}
                  </span>
                </div>
                {linkedAccount.emails.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRecipients(linkedAccount.emails.join(", "))}
                    className="text-[11px] font-semibold theme-accent-text hover:underline cursor-pointer"
                  >
                    Usar e-mails do titular ({linkedAccount.emails.length})
                  </button>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Destinatários (Para) *</label>
                <input
                  type="text"
                  required
                  value={recipients}
                  onChange={(e) => setRecipients(e.target.value)}
                  placeholder="diretoria@cliente.com.br, ti@cliente.com.br"
                  className="w-full ui-control"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Cópia (Cc)</label>
                <input
                  type="text"
                  value={ccRecipients}
                  onChange={(e) => setCcRecipients(e.target.value)}
                  placeholder="opcional@softlanti.com.br"
                  className="w-full ui-control"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Assunto *</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full ui-control"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Mensagem *</label>
                <textarea
                  data-lenis-prevent
                  rows={5}
                  required
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full theme-input p-3 text-xs leading-relaxed"
                />
              </div>

              <label className="inline-flex items-center gap-2.5 text-xs font-medium cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeSignatureCard}
                  onChange={(e) => setIncludeSignatureCard(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent)] rounded cursor-pointer"
                />
                <span>Incluir cartão de assinatura salvo no corpo do e-mail</span>
              </label>

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-xs text-red-400"
                >
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={sending}
                  className="ui-btn ui-btn-secondary"
                >
                  Cancelar
                </button>
                <button type="submit" disabled={sending} className="ui-btn theme-accent-bg">
                  <Send className="w-4 h-4" />
                  {sending ? "Enviando..." : "Enviar PDF Agora"}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}