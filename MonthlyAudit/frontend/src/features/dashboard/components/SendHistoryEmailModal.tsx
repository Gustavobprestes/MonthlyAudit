import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Mail, Send, X } from "lucide-react";
import { apiFetch } from "../../../lib/api";
import { modalBackdropVariants, modalPanelVariants } from "../../../lib/motion";
import type { HistoryRecord } from "../../../types/audit";

interface SendHistoryEmailModalProps {
  record: HistoryRecord | null;
  onClose: () => void;
  onSent: (msg: string) => void;
}

export function SendHistoryEmailModal({
  record,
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

  useEffect(() => {
    if (!record) return;
    setRecipients("");
    setCcRecipients("");
    setIncludeSignatureCard(true);
    setSubject(
      `Relatório Mensal de Auditoria TI — ${record.client_name} (${record.reference_month})`
    );
    setBody(
      `Olá,\n\nSegue em anexo o Relatório Executivo de Auditoria, Segurança e Continuidade referente à competência ${record.reference_month} para ${record.client_name}.\n\nQualquer dúvida, nossa equipe de engenharia está à disposição.\n\nAtenciosamente,\nEquipe Softlan TI`
    );
    setError(null);
  }, [record]);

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