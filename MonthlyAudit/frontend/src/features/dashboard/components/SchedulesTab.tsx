import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  CalendarClock,
  CheckCircle2,
  History,
  Image as ImageIcon,
  ImagePlus,
  Link2,
  Mail,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Send,
  Trash2,
  Unlink,
  AlertTriangle,
  X,
} from "lucide-react";
import { AnimatedSelect } from "../../../components/AnimatedSelect";
import { ConfirmModal } from "../../../components/ConfirmModal";
import {
  DayOfMonthPicker,
  TimeSlotPicker,
} from "../../../components/ScheduleDateTimePicker";
import { apiFetch } from "../../../lib/api";
import { pageTransitionVariants } from "../../../lib/motion";
import type {
  ClientMapping,
  GmailStatus,
  HistoryRecord,
  PdfLetterhead,
  ReportTemplate,
  ScheduledEmailJob,
} from "../../../types/audit";

interface SchedulesTabProps {
  clients: ClientMapping[];
  templates: ReportTemplate[];
  letterheads: PdfLetterhead[];
  onNotify: (msg: string, tone?: "success" | "error" | "warning" | "info") => void;
  onBusyChange?: (busy: boolean) => void;
}

const DEFAULT_SUBJECT = "Relatório Mensal de Auditoria TI — {cliente} ({mes})";
const DEFAULT_BODY =
  "Olá,\n\nSegue em anexo o Relatório Executivo Mensal de Auditoria, Segurança e Continuidade referente à competência {mes} para {cliente}.\n\nQualquer dúvida, nossa equipe de engenharia está à disposição.\n\nAtenciosamente,\nEquipe Softlan TI";

export function SchedulesTab({
  clients,
  templates,
  letterheads,
  onNotify,
  onBusyChange,
}: SchedulesTabProps) {
  const [mode, setMode] = useState<"schedule" | "history">("schedule");
  const [gmail, setGmail] = useState<GmailStatus | null>(null);
  const [jobs, setJobs] = useState<ScheduledEmailJob[]>([]);
  const [historyList, setHistoryList] = useState<HistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [runningId, setRunningId] = useState<number | null>(null);
  const [uploadingSignature, setUploadingSignature] = useState(false);
  const signatureInputRef = useRef<HTMLInputElement>(null);

  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    tone: "danger" | "warning";
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Campos de Agendamento
  const [editingId, setEditingId] = useState<number | null>(null);
  const [clientId, setClientId] = useState<string>("");
  const [templateId, setTemplateId] = useState<string>("");
  const [letterheadId, setLetterheadId] = useState<string>("");
  const [recipients, setRecipients] = useState("");
  const [ccRecipients, setCcRecipients] = useState("");
  const [subject, setSubject] = useState(DEFAULT_SUBJECT);
  const [body, setBody] = useState(DEFAULT_BODY);
  const [dayOfMonth, setDayOfMonth] = useState("1");
  const [sendTime, setSendTime] = useState("08:00");
  const [monthOffset, setMonthOffset] = useState<"-1" | "0">("-1");
  const [includeSignatureCard, setIncludeSignatureCard] = useState(true);

  // Campos de Envio do Histórico
  const [selectedHistoryId, setSelectedHistoryId] = useState<string>("");
  const [sendingHistory, setSendingHistory] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [status, list, hist] = await Promise.all([
        apiFetch<GmailStatus>("/api/v1/gmail/status"),
        apiFetch<ScheduledEmailJob[]>("/api/v1/schedules"),
        apiFetch<HistoryRecord[]>("/api/v1/audit/history"),
      ]);
      setGmail(status);
      setJobs(list || []);
      setHistoryList(hist || []);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Erro ao carregar agendamentos.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setClientId("");
    setTemplateId("");
    setLetterheadId("");
    setRecipients("");
    setCcRecipients("");
    setSubject(DEFAULT_SUBJECT);
    setBody(DEFAULT_BODY);
    setDayOfMonth("1");
    setSendTime("08:00");
    setMonthOffset("-1");
    setIncludeSignatureCard(true);
  };

  const handleConnectGmail = async () => {
    try {
      const res = await apiFetch<{ auth_url: string }>("/api/v1/gmail/connect");
      window.location.href = res.auth_url;
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Erro ao iniciar conexão com o Gmail.", "error");
    }
  };

  const handleDisconnectGmail = () => {
    setConfirmState({
      title: "Desconectar conta Gmail?",
      description:
        "Os agendamentos automáticos vinculados ao seu perfil deixarão de ser enviados até que você reconecte sua conta.",
      confirmLabel: "Desconectar",
      tone: "warning",
      onConfirm: async () => {
        try {
          await apiFetch("/api/v1/gmail/disconnect", { method: "POST" });
          setGmail((prev) => (prev ? { ...prev, connected: false, connected_at: null } : null));
          onNotify("Conta Gmail desconectada.", "warning");
        } catch (err) {
          onNotify(err instanceof Error ? err.message : "Erro ao desconectar Gmail.", "error");
        }
      },
    });
  };

  const handleSignatureFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      onNotify("Selecione uma imagem PNG, JPG ou WebP.", "warning");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      onNotify("A imagem do cartão deve ter no máximo 2 MB.", "warning");
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || "");
      setUploadingSignature(true);
      try {
        const res = await apiFetch<{
          has_signature_card: boolean;
          signature_card_data: string | null;
        }>("/api/v1/gmail/signature", {
          method: "PUT",
          body: JSON.stringify({ image_data: dataUrl }),
        });
        setGmail((prev) =>
          prev
            ? {
                ...prev,
                has_signature_card: res.has_signature_card,
                signature_card_data: res.signature_card_data,
              }
            : prev
        );
        onNotify("Cartão de assinatura salvo no seu perfil!", "success");
      } catch (err) {
        onNotify(
          err instanceof Error ? err.message : "Erro ao salvar cartão de assinatura.",
          "error"
        );
      } finally {
        setUploadingSignature(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteSignature = () => {
    setConfirmState({
      title: "Remover cartão de assinatura?",
      description: "O cartão salvo deixará de ser anexado automaticamente aos próximos e-mails.",
      confirmLabel: "Remover",
      tone: "danger",
      onConfirm: async () => {
        try {
          await apiFetch("/api/v1/gmail/signature", { method: "DELETE" });
          setGmail((prev) =>
            prev ? { ...prev, has_signature_card: false, signature_card_data: null } : prev
          );
          onNotify("Cartão de assinatura removido.", "warning");
        } catch (err) {
          onNotify(err instanceof Error ? err.message : "Erro ao remover cartão.", "error");
        }
      },
    });
  };

  const handleEdit = (job: ScheduledEmailJob) => {
    setMode("schedule");
    setEditingId(job.id);
    setClientId(String(job.client_mapping_id));
    setTemplateId(job.template_id ? String(job.template_id) : "");
    setLetterheadId(job.letterhead_id ? String(job.letterhead_id) : "");
    setRecipients(job.recipients);
    setCcRecipients(job.cc_recipients || "");
    setSubject(job.subject);
    setBody(job.body);
    setDayOfMonth(String(job.day_of_month));
    setSendTime(
      `${String(job.send_hour).padStart(2, "0")}:${String(job.send_minute).padStart(2, "0")}`
    );
    setMonthOffset(job.month_offset === 0 ? "0" : "-1");
    setIncludeSignatureCard(job.include_signature_card ?? true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmitSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId || !recipients.trim()) {
      onNotify("Selecione o cliente e informe ao menos um e-mail destinatário.", "warning");
      return;
    }

    const [hStr, mStr] = sendTime.split(":");
    const payload = {
      client_mapping_id: Number(clientId),
      template_id: templateId ? Number(templateId) : null,
      letterhead_id: letterheadId ? Number(letterheadId) : null,
      recipients: recipients.trim(),
      cc_recipients: ccRecipients.trim() || null,
      subject: subject.trim(),
      body: body.trim(),
      day_of_month: Math.min(28, Math.max(1, Number(dayOfMonth) || 1)),
      send_hour: Math.min(23, Math.max(0, Number(hStr) || 8)),
      send_minute: Math.min(59, Math.max(0, Number(mStr) || 0)),
      month_offset: Number(monthOffset) as -1 | 0,
      is_active: true,
      include_signature_card: includeSignatureCard,
    };

    setSaving(true);
    try {
      if (editingId) {
        const updated = await apiFetch<ScheduledEmailJob>(`/api/v1/schedules/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setJobs((prev) => prev.map((j) => (j.id === editingId ? updated : j)));
        onNotify("Agendamento atualizado com sucesso!", "success");
      } else {
        const created = await apiFetch<ScheduledEmailJob>("/api/v1/schedules", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setJobs((prev) => [created, ...prev]);
        onNotify("Agendamento criado e ativado!", "success");
      }
      resetForm();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Erro ao salvar agendamento.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSendFromHistory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gmail?.connected) {
      onNotify("Conecte sua conta Gmail antes de enviar.", "warning");
      return;
    }
    if (!selectedHistoryId || !recipients.trim()) {
      onNotify("Selecione um relatório do histórico e informe ao menos um destinatário.", "warning");
      return;
    }

    setSendingHistory(true);
    onBusyChange?.(true);
    try {
      const res = await apiFetch<{ ok: boolean; recipients: string[] }>(
        `/api/v1/audit/history/${selectedHistoryId}/send-email`,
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
      onNotify(`PDF do histórico enviado para ${res.recipients.join(", ")}!`, "success");
      setSelectedHistoryId("");
      setRecipients("");
      setCcRecipients("");
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Falha ao enviar relatório do histórico.",
        "error"
      );
    } finally {
      setSendingHistory(false);
      onBusyChange?.(false);
    }
  };

  const handleScheduleFromHistory = async () => {
    if (!selectedHistoryId || !recipients.trim()) {
      onNotify("Selecione um relatório do histórico e informe ao menos um destinatário.", "warning");
      return;
    }
    const record = historyList.find((h) => String(h.id) === selectedHistoryId);
    if (!record) return;

    const [hStr, mStr] = sendTime.split(":");
    setSaving(true);
    try {
      const created = await apiFetch<ScheduledEmailJob>("/api/v1/schedules", {
        method: "POST",
        body: JSON.stringify({
          client_mapping_id: record.client_mapping_id,
          template_id: null,
          letterhead_id: letterheadId ? Number(letterheadId) : null,
          history_report_id: record.id,
          recipients: recipients.trim(),
          cc_recipients: ccRecipients.trim() || null,
          subject: subject.trim(),
          body: body.trim(),
          day_of_month: Math.min(28, Math.max(1, Number(dayOfMonth) || 1)),
          send_hour: Math.min(23, Math.max(0, Number(hStr) || 8)),
          send_minute: Math.min(59, Math.max(0, Number(mStr) || 0)),
          month_offset: 0,
          is_active: true,
          include_signature_card: includeSignatureCard,
        }),
      });
      setJobs((prev) => [created, ...prev]);
      onNotify(
        `Envio do PDF (${record.reference_month}) agendado para o dia ${dayOfMonth.padStart(2, "0")} às ${sendTime}!`,
        "success"
      );
      setSelectedHistoryId("");
      setRecipients("");
      setCcRecipients("");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Erro ao agendar envio do histórico.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (job: ScheduledEmailJob) => {
    try {
      const updated = await apiFetch<ScheduledEmailJob>(`/api/v1/schedules/${job.id}`, {
        method: "PUT",
        body: JSON.stringify({ is_active: !job.is_active }),
      });
      setJobs((prev) => prev.map((j) => (j.id === job.id ? updated : j)));
      onNotify(
        updated.is_active ? "Agendamento reativado." : "Agendamento pausado.",
        updated.is_active ? "success" : "warning"
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Erro ao alterar status.", "error");
    }
  };

  const handleDelete = (job: ScheduledEmailJob) => {
    setConfirmState({
      title: "Excluir agendamento?",
      description: `O agendamento de envio para ${getClientName(job.client_mapping_id)} será removido definitivamente.`,
      confirmLabel: "Excluir",
      tone: "danger",
      onConfirm: async () => {
        try {
          await apiFetch(`/api/v1/schedules/${job.id}`, { method: "DELETE" });
          setJobs((prev) => prev.filter((j) => j.id !== job.id));
          if (editingId === job.id) resetForm();
          onNotify("Agendamento excluído.", "warning");
        } catch (err) {
          onNotify(err instanceof Error ? err.message : "Erro ao excluir agendamento.", "error");
        }
      },
    });
  };

  const handleRunNow = async (job: ScheduledEmailJob) => {
    if (!gmail?.connected) {
      onNotify("Conecte sua conta Gmail antes de disparar o envio.", "warning");
      return;
    }
    setRunningId(job.id);
    onBusyChange?.(true);
    try {
      const res = await apiFetch<{ ok: boolean; reference_month: string; recipients: string[] }>(
        `/api/v1/schedules/${job.id}/run-now`,
        { method: "POST" }
      );
      onNotify(
        `Relatório (${res.reference_month}) enviado para ${res.recipients.join(", ")}!`,
        "success"
      );
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Falha ao disparar envio.", "error");
      await loadAll();
    } finally {
      setRunningId(null);
      onBusyChange?.(false);
    }
  };

  const getClientName = (id: number) =>
    clients.find((c) => c.id === id)?.display_name || `Cliente #${id}`;

  const getTemplateName = (id: number | null) =>
    id ? templates.find((t) => t.id === id)?.name || `Modelo #${id}` : "Padrão Completo Softlan TI";

  const getLetterheadName = (id?: number | null) =>
    id ? letterheads.find((lh) => lh.id === id)?.name || `Timbrado #${id}` : null;

  return (
    <>
      <motion.div
        key="tab-schedules"
        variants={pageTransitionVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        className="space-y-6 w-full"
      >
        {/* Card de Status / Conexão Gmail do Perfil */}
        <section className="squircle-card scroll-card p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="h-11 w-11 rounded-2xl theme-pill flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5 theme-accent-text" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold">
                  Integração Gmail do Perfil ({gmail?.email || "..."})
                </h2>
                {gmail?.connected ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-500 text-[10px] font-bold uppercase">
                    <CheckCircle2 className="w-3 h-3" /> Conectado
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-500 text-[10px] font-bold uppercase">
                    <AlertTriangle className="w-3 h-3" /> Desconectado
                  </span>
                )}
              </div>
              <p className="text-xs theme-text-muted mt-0.5">
                Os relatórios são enviados diretamente pela sua conta Google com escopo restrito
                apenas para envio (gmail.send).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {gmail?.connected ? (
              <button
                type="button"
                onClick={handleDisconnectGmail}
                className="ui-btn ui-btn-secondary text-red-500"
              >
                <Unlink className="w-4 h-4" />
                Desconectar Gmail
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnectGmail}
                className="ui-btn theme-accent-bg"
              >
                <Link2 className="w-4 h-4" />
                Conectar Gmail para Envios
              </button>
            )}
          </div>
        </section>

        {/* Cartão de Assinatura do Perfil */}
        <section className="squircle-card scroll-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl theme-pill flex items-center justify-center shrink-0">
                <ImageIcon className="w-5 h-5 theme-accent-text" />
              </div>
              <div>
                <h3 className="text-sm font-bold">Cartão de Assinatura no E-mail</h3>
                <p className="text-xs theme-text-muted">
                  Envie seu cartão corporativo (PNG/JPG até 2 MB) para anexá-lo automaticamente ao
                  rodapé dos e-mails enviados.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={signatureInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleSignatureFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingSignature}
                onClick={() => signatureInputRef.current?.click()}
                className="ui-btn ui-btn-sm ui-btn-secondary"
              >
                <ImagePlus className="w-4 h-4 theme-accent-text" />
                {uploadingSignature
                  ? "Salvando..."
                  : gmail?.signature_card_data
                    ? "Trocar Cartão"
                    : "Enviar Cartão (PNG/JPG)"}
              </button>

              {gmail?.signature_card_data && (
                <button
                  type="button"
                  onClick={handleDeleteSignature}
                  className="ui-btn ui-btn-sm ui-btn-secondary px-2.5 text-red-500 hover:bg-red-500/20"
                  title="Remover cartão de assinatura"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {gmail?.signature_card_data && (
            <div
              className="p-3 rounded-2xl bg-black/20 border inline-block max-w-full"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <img
                src={gmail.signature_card_data}
                alt="Pré-visualização do cartão de assinatura"
                className="max-h-36 w-auto rounded-xl object-contain"
              />
            </div>
          )}
        </section>

        {/* Seletor de Modo */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMode("schedule")}
            className={`ui-btn ui-btn-sm ${
              mode === "schedule" ? "theme-accent-bg" : "ui-btn-secondary"
            }`}
          >
            <CalendarClock className="w-4 h-4" />
            Agendamento Mensal Automático
          </button>

          <button
            type="button"
            onClick={() => setMode("history")}
            className={`ui-btn ui-btn-sm ${
              mode === "history" ? "theme-accent-bg" : "ui-btn-secondary"
            }`}
          >
            <History className="w-4 h-4" />
            Enviar Relatório do Histórico ({historyList.length})
          </button>
        </div>

        {/* Formulário Principal */}
        {mode === "schedule" ? (
          <section className="squircle-card scroll-card p-5 sm:p-6 space-y-4 relative z-20">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 theme-accent-text" />
                <h3 className="text-sm font-bold uppercase tracking-wider">
                  {editingId ? `Editar Agendamento #${editingId}` : "Novo Agendamento Mensal de PDF"}
                </h3>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="ui-btn ui-btn-sm ui-btn-secondary"
                >
                  <X className="w-3.5 h-3.5" /> Cancelar Edição
                </button>
              )}
            </div>

            <form onSubmit={handleSubmitSchedule} className="space-y-4">
              <div className="grid md:grid-cols-12 gap-4">
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold mb-1.5">Cliente / Serventia *</label>
                  <AnimatedSelect
                    value={clientId}
                    onChange={setClientId}
                    placeholder="Selecione o cliente..."
                    options={clients.map((c) => ({
                      value: String(c.id),
                      label: c.display_name,
                      sublabel: `GLPI #${c.glpi_entity_id}`,
                    }))}
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold mb-1.5">Modelo de PDF</label>
                  <AnimatedSelect
                    value={templateId}
                    onChange={(val) => {
                      setTemplateId(val);
                      const tpl = templates.find((t) => String(t.id) === val);
                      if (tpl && tpl.letterhead_id && !letterheadId) {
                        setLetterheadId(String(tpl.letterhead_id));
                      }
                    }}
                    searchable={false}
                    placeholder="Padrão Completo Softlan TI"
                    options={[
                      { value: "", label: "Padrão Completo Softlan TI" },
                      ...templates.map((t) => ({ value: String(t.id), label: t.name })),
                    ]}
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold mb-1.5">Papel Timbrado (PDF)</label>
                  <AnimatedSelect
                    value={letterheadId}
                    onChange={setLetterheadId}
                    searchable={false}
                    placeholder="Padrão (Sem timbrado)"
                    options={[
                      { value: "", label: "Padrão (Sem timbrado)" },
                      ...letterheads.map((lh) => ({
                        value: String(lh.id),
                        label: lh.name,
                        sublabel: `Topo ${lh.margin_top_mm}mm • Base ${lh.margin_bottom_mm}mm`,
                      })),
                    ]}
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold mb-1.5">
                    Competência do Relatório
                  </label>
                  <AnimatedSelect
                    value={monthOffset}
                    onChange={(v) => setMonthOffset(v as "-1" | "0")}
                    searchable={false}
                    options={[
                      { value: "-1", label: "Mês Anterior (Recomendado)" },
                      { value: "0", label: "Mês Atual" },
                    ]}
                  />
                </div>
              </div>

              <div className="grid md:grid-cols-12 gap-4">
                <div className="md:col-span-5">
                  <label className="block text-xs font-semibold mb-1.5">
                    Destinatários (Para) *
                  </label>
                  <input
                    type="text"
                    required
                    value={recipients}
                    onChange={(e) => setRecipients(e.target.value)}
                    placeholder="diretoria@cliente.com.br, ti@cliente.com.br"
                    className="w-full ui-control"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold mb-1.5">Cópia (Cc)</label>
                  <input
                    type="text"
                    value={ccRecipients}
                    onChange={(e) => setCcRecipients(e.target.value)}
                    placeholder="opcional@softlanti.com.br"
                    className="w-full ui-control"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold mb-1.5">Dia do Mês</label>
                  <DayOfMonthPicker value={dayOfMonth} onChange={setDayOfMonth} />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold mb-1.5">Horário (BRT)</label>
                  <TimeSlotPicker value={sendTime} onChange={setSendTime} />
                </div>
              </div>

              <div className="grid md:grid-cols-12 gap-4">
                <div className="md:col-span-12">
                  <label className="block text-xs font-semibold mb-1.5">
                    Assunto (aceita variáveis {"{cliente}"} e {"{mes}"})
                  </label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full ui-control"
                  />
                </div>

                <div className="md:col-span-12">
                  <label className="block text-xs font-semibold mb-1.5">Corpo do E-mail</label>
                  <textarea
                    data-lenis-prevent
                    rows={4}
                    required
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    className="w-full theme-input p-3.5 text-xs leading-relaxed"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2.5 text-xs font-medium cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeSignatureCard}
                    onChange={(e) => setIncludeSignatureCard(e.target.checked)}
                    className="w-4 h-4 accent-[var(--accent)] rounded cursor-pointer"
                  />
                  <span>
                    Incluir cartão de assinatura no corpo do e-mail{" "}
                    {!gmail?.has_signature_card && (
                      <span className="theme-text-muted">(nenhum cartão salvo ainda)</span>
                    )}
                  </span>
                </label>

                <button type="submit" disabled={saving} className="ui-btn theme-accent-bg">
                  <Plus className="w-4 h-4" />
                  {saving
                    ? "Salvando..."
                    : editingId
                      ? "Atualizar Agendamento"
                      : "Salvar Agendamento Mensal"}
                </button>
              </div>
            </form>
          </section>
        ) : (
          <section className="squircle-card scroll-card p-5 sm:p-6 space-y-4 relative z-20">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 theme-accent-text" />
              <h3 className="text-sm font-bold uppercase tracking-wider">
                Enviar PDF Já Arquivado no Histórico
              </h3>
            </div>

            <form onSubmit={handleSendFromHistory} className="space-y-4">
              <div className="grid md:grid-cols-12 gap-4">
                <div className="md:col-span-12">
                  <label className="block text-xs font-semibold mb-1.5">
                    Relatório do Histórico *
                  </label>
                  <AnimatedSelect
                    value={selectedHistoryId}
                    onChange={setSelectedHistoryId}
                    placeholder="Selecione o PDF já gerado no histórico..."
                    options={historyList.map((h) => ({
                      value: String(h.id),
                      label: `${h.client_name} — ${h.reference_month}`,
                      sublabel: `Modelo: ${h.template_name} • Hash: ${h.sha256_hash.slice(0, 10)}`,
                    }))}
                  />
                </div>

                <div className="md:col-span-5">
                  <label className="block text-xs font-semibold mb-1.5">
                    Destinatários (Para) *
                  </label>
                  <input
                    type="text"
                    required
                    value={recipients}
                    onChange={(e) => setRecipients(e.target.value)}
                    placeholder="diretoria@cliente.com.br, ti@cliente.com.br"
                    className="w-full ui-control"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold mb-1.5">Cópia (Cc)</label>
                  <input
                    type="text"
                    value={ccRecipients}
                    onChange={(e) => setCcRecipients(e.target.value)}
                    placeholder="opcional@softlanti.com.br"
                    className="w-full ui-control"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold mb-1.5">Dia do Mês</label>
                  <DayOfMonthPicker value={dayOfMonth} onChange={setDayOfMonth} />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold mb-1.5">Horário (BRT)</label>
                  <TimeSlotPicker value={sendTime} onChange={setSendTime} />
                </div>

                <div className="md:col-span-12">
                  <label className="block text-xs font-semibold mb-1.5">
                    Assunto (aceita variáveis {"{cliente}"} e {"{mes}"})
                  </label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full ui-control"
                  />
                </div>

                <div className="md:col-span-12">
                  <label className="block text-xs font-semibold mb-1.5">Corpo do E-mail</label>
                  <textarea
                    data-lenis-prevent
                    rows={4}
                    required
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    className="w-full theme-input p-3.5 text-xs leading-relaxed"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2.5 text-xs font-medium cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeSignatureCard}
                    onChange={(e) => setIncludeSignatureCard(e.target.checked)}
                    className="w-4 h-4 accent-[var(--accent)] rounded cursor-pointer"
                  />
                  <span>
                    Incluir cartão de assinatura no corpo do e-mail{" "}
                    {!gmail?.has_signature_card && (
                      <span className="theme-text-muted">(nenhum cartão salvo ainda)</span>
                    )}
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={saving || sendingHistory}
                    onClick={handleScheduleFromHistory}
                    className="ui-btn ui-btn-secondary"
                  >
                    <CalendarClock className="w-4 h-4 theme-accent-text" />
                    {saving ? "Agendando..." : "Agendar Envio"}
                  </button>

                  <button
                    type="submit"
                    disabled={sendingHistory || saving}
                    className="ui-btn theme-accent-bg"
                  >
                    <Send className="w-4 h-4" />
                    {sendingHistory ? "Enviando PDF..." : "Enviar Agora"}
                  </button>
                </div>
              </div>
            </form>
          </section>
        )}

        {/* Lista de Agendamentos do Perfil */}
        <section className="squircle-card scroll-card p-5 sm:p-6 space-y-4 relative z-10">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider tabular-nums-strict">
              Meus Envios Agendados ({jobs.length})
            </h3>
          </div>

          {loading ? (
            <div className="space-y-3">
              <div className="h-20 w-full ui-skeleton" />
              <div className="h-20 w-full ui-skeleton" />
            </div>
          ) : jobs.length === 0 ? (
            <p className="text-xs theme-text-muted py-6 text-center">
              Nenhum agendamento cadastrado para o seu perfil ainda.
            </p>
          ) : (
            <div className="space-y-3">
              {jobs.map((job) => {
                const lhName = getLetterheadName(job.letterhead_id);
                return (
                  <div
                    key={job.id}
                    className="p-4 rounded-2xl theme-pill interactive-card flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold">
                          {getClientName(job.client_mapping_id)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            job.is_active
                              ? "bg-emerald-500/20 text-emerald-500"
                              : "bg-slate-500/20 theme-text-muted"
                          }`}
                        >
                          {job.is_active ? "Ativo" : "Pausado"}
                        </span>
                        {job.history_report_id && (
                          <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-400 text-[10px] font-bold uppercase">
                            PDF do Histórico (Único)
                          </span>
                        )}
                        {lhName && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-[10px] font-bold uppercase">
                            Timbrado: {lhName}
                          </span>
                        )}
                        {job.last_status === "sent" && (
                          <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-400 text-[10px] font-bold uppercase">
                            Último envio OK
                          </span>
                        )}
                        {job.last_status === "error" && (
                          <span
                            title={job.last_error || "Erro no último envio"}
                            className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 text-[10px] font-bold uppercase"
                          >
                            Erro no envio
                          </span>
                        )}
                      </div>

                      <div className="text-xs theme-text-muted font-mono tabular-nums-strict">
                        Todo dia <strong>{String(job.day_of_month).padStart(2, "0")}</strong> às{" "}
                        <strong>
                          {String(job.send_hour).padStart(2, "0")}:
                          {String(job.send_minute).padStart(2, "0")}
                        </strong>{" "}
                        • Modelo: {getTemplateName(job.template_id)}
                      </div>
                      <div className="text-xs theme-text-muted truncate">
                        Para: <span className="theme-text-primary">{job.recipients}</span>
                      </div>
                      {job.last_error && (
                        <div className="text-[11px] text-red-400 font-mono truncate">
                          {job.last_error}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={runningId === job.id}
                        onClick={() => handleRunNow(job)}
                        className="ui-btn ui-btn-sm theme-accent-bg"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {runningId === job.id ? "Enviando..." : "Enviar Agora"}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleActive(job)}
                        className="ui-btn ui-btn-sm ui-btn-secondary px-2.5"
                        title={job.is_active ? "Pausar" : "Ativar"}
                      >
                        {job.is_active ? (
                          <PauseCircle className="w-4 h-4" />
                        ) : (
                          <PlayCircle className="w-4 h-4 text-emerald-500" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleEdit(job)}
                        className="ui-btn ui-btn-sm ui-btn-secondary px-2.5"
                        title="Editar agendamento"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDelete(job)}
                        className="ui-btn ui-btn-sm ui-btn-secondary px-2.5 hover:bg-red-500/20 text-red-500"
                        title="Excluir agendamento"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </motion.div>

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title || ""}
        description={confirmState?.description || ""}
        confirmLabel={confirmState?.confirmLabel}
        tone={confirmState?.tone}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          const action = confirmState?.onConfirm;
          setConfirmState(null);
          if (action) await action();
        }}
      />
    </>
  );
}