import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  History,
  Mail,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Send,
  Settings2,
  Smartphone,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { AnimatedSelect } from "../../../components/AnimatedSelect";
import { ConfirmModal } from "../../../components/ConfirmModal";
import {
  DayOfMonthPicker,
  TimeSlotPicker,
} from "../../../components/ScheduleDateTimePicker";
import { WhatsAppIcon } from "../../../components/SoftlanSystemIcons";
import type { ToastTone } from "../../../components/ToastStack";
import { apiFetch } from "../../../lib/api";
import { pageTransitionVariants } from "../../../lib/motion";
import type {
  ClientAccount,
  ClientMapping,
  DigisacStatus,
  DispatchChannel,
  GmailStatus,
  HistoryRecord,
  PdfLetterhead,
  ReportTemplate,
  ScheduledEmailJob,
  WhatsappMessageTemplate,
} from "../../../types/audit";

interface SchedulesTabProps {
  clients: ClientMapping[];
  clientAccounts: ClientAccount[];
  templates: ReportTemplate[];
  letterheads: PdfLetterhead[];
  whatsappTemplates?: WhatsappMessageTemplate[];
  gmail: GmailStatus | null;
  digisacStatus?: DigisacStatus | null;
  preselectedClientId?: string | null;
  onClearPreselectedClient?: () => void;
  onOpenGmailSettings: () => void;
  onNotify: (msg: string, tone?: ToastTone) => void;
  onBusyChange?: (busy: boolean) => void;
}

type GmailStatusWithWarning = GmailStatus & { status_warning?: string | null };

const DEFAULT_SUBJECT = "Relatório Mensal de Auditoria TI — {cliente} ({mes})";
const DEFAULT_BODY =
  "Olá,\n\nSegue em anexo o Relatório Executivo Mensal de Auditoria, Segurança e Continuidade referente à competência {mes} para {cliente}.\n\nQualquer dúvida, nossa equipe de engenharia está à disposição.\n\nAtenciosamente,\nEquipe Softlan TI";

export function SchedulesTab({
  clients,
  clientAccounts,
  templates,
  letterheads,
  whatsappTemplates = [],
  gmail,
  digisacStatus = null,
  preselectedClientId,
  onClearPreselectedClient,
  onOpenGmailSettings,
  onNotify,
  onBusyChange,
}: SchedulesTabProps) {
  const [mode, setMode] = useState<"schedule" | "history">("schedule");
  const [jobs, setJobs] = useState<ScheduledEmailJob[]>([]);
  const [historyList, setHistoryList] = useState<HistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [runningId, setRunningId] = useState<number | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [clientId, setClientId] = useState<string>("");
  const [dispatchChannel, setDispatchChannel] = useState<DispatchChannel>("email");
  const [templateId, setTemplateId] = useState<string>("");
  const [letterheadId, setLetterheadId] = useState<string>("");

  // E-mail
  const [recipients, setRecipients] = useState("");
  const [ccRecipients, setCcRecipients] = useState("");
  const [subject, setSubject] = useState(DEFAULT_SUBJECT);
  const [body, setBody] = useState(DEFAULT_BODY);

  // WhatsApp
  const [whatsappRecipients, setWhatsappRecipients] = useState("");
  const [whatsappTemplateId, setWhatsappTemplateId] = useState<string>("");

  const [dayOfMonth, setDayOfMonth] = useState("1");
  const [sendTime, setSendTime] = useState("08:00");
  const [monthOffset, setMonthOffset] = useState<"-1" | "0">("-1");
  const [includeSignatureCard, setIncludeSignatureCard] = useState(true);

  const [selectedHistoryId, setSelectedHistoryId] = useState<string>("");
  const [sendingHistory, setSendingHistory] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ScheduledEmailJob | null>(null);
  const [deleting, setDeleting] = useState(false);

  const gmailWarning = (gmail as GmailStatusWithWarning | null)?.status_warning || null;

  const resolveHolderByClientId = (cId: number | string): ClientAccount | null => {
    const numericId = Number(cId);
    if (!numericId) return null;
    const client = clients.find((c) => c.id === numericId);
    if (!client) return null;
    if (client.client_account_id) {
      const byId = clientAccounts.find((a) => a.id === client.client_account_id);
      if (byId) return byId;
    }
    return (
      clientAccounts.find((a) => a.glpi_entity_id === client.glpi_entity_id) || null
    );
  };

  const loadJobsAndHistory = async () => {
    setLoading(true);
    try {
      const [list, hist] = await Promise.all([
        apiFetch<ScheduledEmailJob[]>("/api/v1/schedules"),
        apiFetch<HistoryRecord[]>("/api/v1/audit/history"),
      ]);
      setJobs(list || []);
      setHistoryList(hist || []);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Erro ao carregar agendamentos.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadJobsAndHistory();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setClientId("");
    setDispatchChannel("email");
    setTemplateId("");
    setLetterheadId("");
    setRecipients("");
    setCcRecipients("");
    setSubject(DEFAULT_SUBJECT);
    setBody(DEFAULT_BODY);
    setWhatsappRecipients("");
    setWhatsappTemplateId("");
    setDayOfMonth("1");
    setSendTime("08:00");
    setMonthOffset("-1");
    setIncludeSignatureCard(true);
  };

  // Não preenche contatos do titular automaticamente para evitar envios acidentais em testes
  const applyClientSelection = (newClientId: string) => {
    setClientId(newClientId);
  };

  useEffect(() => {
    if (!preselectedClientId) return;
    setMode("schedule");
    setEditingId(null);
    applyClientSelection(preselectedClientId);
    onClearPreselectedClient?.();
  }, [preselectedClientId]);

  const handleSelectTemplate = (newTplId: string) => {
    setTemplateId(newTplId);
    if (newTplId) {
      const tpl = templates.find((t) => String(t.id) === newTplId);
      if (tpl?.letterhead_id) {
        setLetterheadId(String(tpl.letterhead_id));
      }
    }
  };

  // Mantém os campos de destinatários livres; o titular só é preenchido por clique explícito
  const handleSelectHistory = (histId: string) => {
    setSelectedHistoryId(histId);
  };

  const activeHolder = useMemo(() => {
    if (mode === "schedule") {
      return resolveHolderByClientId(clientId);
    }
    const rec = historyList.find((h) => String(h.id) === selectedHistoryId);
    return rec ? resolveHolderByClientId(rec.client_mapping_id) : null;
  }, [mode, clientId, selectedHistoryId, clients, clientAccounts, historyList]);

  const handleEdit = (job: ScheduledEmailJob) => {
    setMode("schedule");
    setEditingId(job.id);
    setClientId(String(job.client_mapping_id));
    setDispatchChannel((job.dispatch_channel as DispatchChannel) || "email");
    setTemplateId(job.template_id ? String(job.template_id) : "");
    setLetterheadId(job.letterhead_id ? String(job.letterhead_id) : "");
    setRecipients(
      Array.isArray(job.recipients) ? job.recipients.join(", ") : String(job.recipients || "")
    );
    setCcRecipients(job.cc_recipients || "");
    setSubject(job.subject || job.subject_template || DEFAULT_SUBJECT);
    setBody(job.body || job.body_template || DEFAULT_BODY);
    setWhatsappRecipients(
      Array.isArray(job.whatsapp_recipients) ? job.whatsapp_recipients.join(", ") : ""
    );
    setWhatsappTemplateId(job.whatsapp_template_id ? String(job.whatsapp_template_id) : "");
    setDayOfMonth(String(job.day_of_month));
    setSendTime(
      `${String(job.send_hour).padStart(2, "0")}:${String(job.send_minute).padStart(2, "0")}`
    );
    setMonthOffset(job.month_offset === 0 ? "0" : "-1");
    setIncludeSignatureCard(job.include_signature_card ?? true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const parseEmailList = (raw: string): string[] =>
    raw
      .split(/[,;\n]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.includes("@"));

  const parsePhoneList = (raw: string): string[] =>
    raw
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.replace(/\D/g, "").length >= 10);

  const handleSubmitSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailList = parseEmailList(recipients);
    const ccList = parseEmailList(ccRecipients);
    const phoneList = parsePhoneList(whatsappRecipients);

    if (!clientId) {
      onNotify("Selecione o cliente / serventia.", "warning");
      return;
    }
    if ((dispatchChannel === "email" || dispatchChannel === "both") && emailList.length === 0) {
      onNotify("Informe ao menos um e-mail destinatário válido.", "warning");
      return;
    }
    if (
      (dispatchChannel === "whatsapp" || dispatchChannel === "both") &&
      phoneList.length === 0
    ) {
      onNotify("Informe ao menos um número de WhatsApp válido (com DDD).", "warning");
      return;
    }

    const [hStr, mStr] = sendTime.split(":");
    const payload = {
      client_mapping_id: Number(clientId),
      template_id: templateId ? Number(templateId) : null,
      letterhead_id: letterheadId ? Number(letterheadId) : null,
      dispatch_channel: dispatchChannel,
      recipients: emailList.join(", "),
      cc_recipients: ccList.length > 0 ? ccList.join(", ") : null,
      subject: subject.trim(),
      body: body.trim(),
      whatsapp_recipients: phoneList,
      whatsapp_template_id: whatsappTemplateId ? Number(whatsappTemplateId) : null,
      day_of_month: Math.min(28, Math.max(1, Number(dayOfMonth) || 1)),
      send_hour: Math.min(23, Math.max(0, Number(hStr) || 8)),
      send_minute: Math.min(59, Math.max(0, Number(mStr) || 0)),
      month_offset: Number(monthOffset) as -1 | 0,
      include_signature_card: includeSignatureCard,
      is_active: true,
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
      onNotify("Conecte sua conta Gmail na aba Admin antes de enviar.", "warning");
      return;
    }
    const emailList = parseEmailList(recipients);
    const ccList = parseEmailList(ccRecipients);
    if (!selectedHistoryId || emailList.length === 0) {
      onNotify(
        "Selecione um relatório do histórico e informe ao menos um destinatário.",
        "warning"
      );
      return;
    }

    setSendingHistory(true);
    onBusyChange?.(true);
    try {
      const res = await apiFetch<{ ok?: boolean; recipients: string[] }>(
        `/api/v1/audit/history/${selectedHistoryId}/send-email`,
        {
          method: "POST",
          body: JSON.stringify({
            recipients: emailList,
            cc_recipients: ccList.length > 0 ? ccList : null,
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
    const emailList = parseEmailList(recipients);
    const ccList = parseEmailList(ccRecipients);
    const phoneList = parsePhoneList(whatsappRecipients);
    if (!selectedHistoryId) {
      onNotify("Selecione um relatório do histórico.", "warning");
      return;
    }
    if (emailList.length === 0 && phoneList.length === 0) {
      onNotify("Informe ao menos um e-mail ou número de WhatsApp.", "warning");
      return;
    }
    const record = historyList.find((h) => String(h.id) === selectedHistoryId);
    if (!record) return;

    const channel: DispatchChannel =
      emailList.length > 0 && phoneList.length > 0
        ? "both"
        : phoneList.length > 0
          ? "whatsapp"
          : "email";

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
          dispatch_channel: channel,
          recipients: emailList.join(", "),
          cc_recipients: ccList.length > 0 ? ccList.join(", ") : null,
          subject: subject.trim(),
          body: body.trim(),
          whatsapp_recipients: phoneList,
          whatsapp_template_id: whatsappTemplateId ? Number(whatsappTemplateId) : null,
          day_of_month: Math.min(28, Math.max(1, Number(dayOfMonth) || 1)),
          send_hour: Math.min(23, Math.max(0, Number(hStr) || 8)),
          send_minute: Math.min(59, Math.max(0, Number(mStr) || 0)),
          month_offset: 0,
          include_signature_card: includeSignatureCard,
          is_active: true,
        }),
      });
      setJobs((prev) => [created, ...prev]);
      onNotify(
        `Envio do PDF (${record.reference_month}) agendado para o dia ${dayOfMonth.padStart(
          2,
          "0"
        )} às ${sendTime}!`,
        "success"
      );
      setSelectedHistoryId("");
      setRecipients("");
      setWhatsappRecipients("");
      setCcRecipients("");
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Erro ao agendar envio do histórico.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (job: ScheduledEmailJob) => {
    try {
      const updated = await apiFetch<ScheduledEmailJob>(`/api/v1/schedules/${job.id}`, {
        method: "PUT",
        body: JSON.stringify({
          is_active: !job.is_active,
        }),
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

  const confirmDeleteJob = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/v1/schedules/${deleteTarget.id}`, { method: "DELETE" });
      setJobs((prev) => prev.filter((j) => j.id !== deleteTarget.id));
      if (editingId === deleteTarget.id) resetForm();
      onNotify("Agendamento excluído.", "warning");
      setDeleteTarget(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Erro ao excluir agendamento.", "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleRunNow = async (job: ScheduledEmailJob) => {
    const ch = job.dispatch_channel || "email";
    if ((ch === "email" || ch === "both") && !gmail?.connected) {
      onNotify("Conecte sua conta Gmail na aba Admin antes de disparar o envio.", "warning");
      return;
    }
    if ((ch === "whatsapp" || ch === "both") && !digisacStatus?.configured) {
      onNotify("Configure o Token do Digisac na aba Admin antes de disparar o WhatsApp.", "warning");
      return;
    }
    setRunningId(job.id);
    onBusyChange?.(true);
    try {
      await apiFetch(`/api/v1/schedules/${job.id}/run-now`, { method: "POST" });
      onNotify(`Disparo imediato iniciado para ${getClientName(job.client_mapping_id)}!`, "success");
      window.setTimeout(() => loadJobsAndHistory(), 2500);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Falha ao disparar envio.", "error");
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
        <section className="squircle-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl theme-pill flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5 theme-accent-text" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold">
                  Canais Ativos: Gmail ({gmail?.email || "..."}) &amp; Digisac WhatsApp
                </span>
                {gmail?.connected ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-500 text-[10px] font-bold uppercase">
                    <CheckCircle2 className="w-3 h-3" /> Gmail OK
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-500 text-[10px] font-bold uppercase">
                    <AlertTriangle className="w-3 h-3" /> Gmail Pendente
                  </span>
                )}
                {digisacStatus?.configured ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-500 text-[10px] font-bold uppercase">
                    <CheckCircle2 className="w-3 h-3" /> Digisac OK
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-500 text-[10px] font-bold uppercase">
                    <AlertTriangle className="w-3 h-3" /> Digisac Pendente
                  </span>
                )}
              </div>
              <p className="text-xs theme-text-muted">
                Informe destinatários livremente para testes ou use os atalhos do Titular vinculado
                para preencher os contatos oficiais.
              </p>
              {gmailWarning && (
                <p className="text-xs text-amber-400 font-medium mt-1">{gmailWarning}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenGmailSettings}
            className="ui-btn ui-btn-sm ui-btn-secondary"
          >
            <Settings2 className="w-4 h-4" />
            Configurar Integrações em Admin
          </button>
        </section>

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

        {mode === "schedule" ? (
          <section className="squircle-card p-5 sm:p-6 space-y-4">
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
              {/* Seletor de Canal */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold">Canal de Disparo</label>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: "email", label: "Somente E-mail (Gmail)" },
                      { id: "whatsapp", label: "Somente WhatsApp (Digisac)" },
                      { id: "both", label: "E-mail + WhatsApp Simultâneo" },
                    ] as { id: DispatchChannel; label: string }[]
                  ).map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setDispatchChannel(ch.id)}
                      className={`ui-btn ui-btn-sm ${
                        dispatchChannel === ch.id ? "theme-accent-bg" : "ui-btn-secondary"
                      }`}
                    >
                      {ch.id !== "email" && <WhatsAppIcon size={13} />}
                      {ch.id !== "whatsapp" && <Mail className="w-3.5 h-3.5" />}
                      {ch.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid md:grid-cols-12 gap-4">
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold mb-1.5">
                    Cliente / Serventia *
                  </label>
                  <AnimatedSelect
                    value={clientId}
                    onChange={applyClientSelection}
                    placeholder="Selecione o cliente..."
                    options={clients.map((c) => {
                      const holder = resolveHolderByClientId(c.id);
                      return {
                        value: String(c.id),
                        label: c.display_name,
                        sublabel: holder
                          ? `Titular: ${holder.holder_name}`
                          : `GLPI #${c.glpi_entity_id}`,
                      };
                    })}
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold mb-1.5">Modelo de PDF</label>
                  <AnimatedSelect
                    value={templateId}
                    onChange={handleSelectTemplate}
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

              {activeHolder && (
                <div className="p-3 rounded-2xl theme-pill flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span className="truncate">
                      Titular vinculado: <strong>{activeHolder.holder_name}</strong> (
                      {activeHolder.registry_class})
                      {activeHolder.cns_code ? ` • CNS ${activeHolder.cns_code}` : ""}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {activeHolder.emails.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setRecipients(activeHolder.emails.join(", "))}
                        className="text-[11px] font-semibold theme-accent-text hover:underline cursor-pointer"
                      >
                        Preencher e-mails ({activeHolder.emails.length})
                      </button>
                    )}
                    {activeHolder.whatsapp_numbers && activeHolder.whatsapp_numbers.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setWhatsappRecipients(activeHolder.whatsapp_numbers.join(", "))
                        }
                        className="text-[11px] font-semibold text-emerald-400 hover:underline cursor-pointer"
                      >
                        Preencher WhatsApp ({activeHolder.whatsapp_numbers.length})
                      </button>
                    )}
                    {(recipients.trim() || whatsappRecipients.trim()) && (
                      <button
                        type="button"
                        onClick={() => {
                          setRecipients("");
                          setWhatsappRecipients("");
                        }}
                        className="text-[11px] font-semibold text-rose-400 hover:underline cursor-pointer"
                      >
                        Limpar destinatários
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="grid md:grid-cols-12 gap-4">
                {(dispatchChannel === "email" || dispatchChannel === "both") && (
                  <div className="md:col-span-4">
                    <label className="block text-xs font-semibold mb-1.5">
                      Destinatários E-mail (Para) *
                    </label>
                    <input
                      type="text"
                      value={recipients}
                      onChange={(e) => setRecipients(e.target.value)}
                      placeholder="diretoria@cliente.com.br, ti@cliente.com.br"
                      className="w-full ui-control"
                    />
                  </div>
                )}

                {(dispatchChannel === "whatsapp" || dispatchChannel === "both") && (
                  <>
                    <div className="md:col-span-4">
                      <label className="block text-xs font-semibold mb-1.5 flex items-center gap-1.5">
                        <Smartphone className="w-3.5 h-3.5 text-emerald-500" />
                        Números WhatsApp (Digisac) *
                      </label>
                      <input
                        type="text"
                        value={whatsappRecipients}
                        onChange={(e) => setWhatsappRecipients(e.target.value)}
                        placeholder="(41) 99988-7766, (41) 98877-6655"
                        className="w-full ui-control font-mono"
                      />
                    </div>

                    <div className="md:col-span-4">
                      <label className="block text-xs font-semibold mb-1.5">
                        Modelo de Mensagem WhatsApp
                      </label>
                      <AnimatedSelect
                        value={whatsappTemplateId}
                        onChange={setWhatsappTemplateId}
                        searchable={false}
                        placeholder="Mensagem Padrão Principal"
                        options={[
                          { value: "", label: "Mensagem Padrão Principal" },
                          ...whatsappTemplates.map((wt) => ({
                            value: String(wt.id),
                            label: wt.name,
                          })),
                        ]}
                      />
                    </div>
                  </>
                )}

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold mb-1.5">Dia do Mês</label>
                  <DayOfMonthPicker value={dayOfMonth} onChange={setDayOfMonth} />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold mb-1.5">Horário (BRT)</label>
                  <TimeSlotPicker value={sendTime} onChange={setSendTime} />
                </div>
              </div>

              {(dispatchChannel === "email" || dispatchChannel === "both") && (
                <div className="grid md:grid-cols-12 gap-4">
                  <div className="md:col-span-12">
                    <label className="block text-xs font-semibold mb-1.5">
                      Assunto do E-mail (aceita variáveis {"{cliente}"} e {"{mes}"})
                    </label>
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full ui-control"
                    />
                  </div>

                  <div className="md:col-span-12">
                    <label className="block text-xs font-semibold mb-1.5">Corpo do E-mail</label>
                    <textarea
                      data-lenis-prevent
                      rows={3}
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      className="w-full theme-input p-3.5 text-xs leading-relaxed"
                    />
                  </div>
                </div>
              )}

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
          <section className="squircle-card p-5 sm:p-6 space-y-4">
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
                    onChange={handleSelectHistory}
                    placeholder="Selecione o PDF já gerado no histórico..."
                    options={historyList.map((h) => ({
                      value: String(h.id),
                      label: `${h.client_name} — ${h.reference_month}`,
                      sublabel: `Modelo: ${h.template_name} • Hash: ${h.sha256_hash.slice(0, 10)}`,
                    }))}
                  />
                </div>

                {activeHolder && (
                  <div className="md:col-span-12 p-3 rounded-2xl theme-pill flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <UserCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span className="truncate">
                        Titular vinculado: <strong>{activeHolder.holder_name}</strong>
                        {activeHolder.cns_code ? ` • CNS ${activeHolder.cns_code}` : ""}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {activeHolder.emails.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setRecipients(activeHolder.emails.join(", "))}
                          className="text-[11px] font-semibold theme-accent-text hover:underline cursor-pointer"
                        >
                          Preencher e-mails ({activeHolder.emails.length})
                        </button>
                      )}
                      {activeHolder.whatsapp_numbers && activeHolder.whatsapp_numbers.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setWhatsappRecipients(activeHolder.whatsapp_numbers.join(", "))
                          }
                          className="text-[11px] font-semibold text-emerald-400 hover:underline cursor-pointer"
                        >
                          Preencher WhatsApp ({activeHolder.whatsapp_numbers.length})
                        </button>
                      )}
                      {(recipients.trim() || whatsappRecipients.trim()) && (
                        <button
                          type="button"
                          onClick={() => {
                            setRecipients("");
                            setWhatsappRecipients("");
                          }}
                          className="text-[11px] font-semibold text-rose-400 hover:underline cursor-pointer"
                        >
                          Limpar destinatários
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold mb-1.5">
                    Destinatários E-mail (Para)
                  </label>
                  <input
                    type="text"
                    value={recipients}
                    onChange={(e) => setRecipients(e.target.value)}
                    placeholder="diretoria@cliente.com.br, ti@cliente.com.br"
                    className="w-full ui-control"
                  />
                </div>

                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold mb-1.5">
                    Destinatários WhatsApp (Agendamento)
                  </label>
                  <input
                    type="text"
                    value={whatsappRecipients}
                    onChange={(e) => setWhatsappRecipients(e.target.value)}
                    placeholder="(41) 99988-7766"
                    className="w-full ui-control font-mono"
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
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full ui-control"
                  />
                </div>

                <div className="md:col-span-12">
                  <label className="block text-xs font-semibold mb-1.5">Corpo do E-mail</label>
                  <textarea
                    data-lenis-prevent
                    rows={3}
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

                <div className="flex flex-wrap items-center justify-end gap-2.5">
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
                    {sendingHistory ? "Enviando PDF..." : "Enviar E-mail Agora"}
                  </button>
                </div>
              </div>
            </form>
          </section>
        )}

        <section className="squircle-card p-5 sm:p-6 space-y-4">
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
                const ch = job.dispatch_channel || "email";
                const recEmailStr = Array.isArray(job.recipients)
                  ? job.recipients.join(", ")
                  : String(job.recipients || "");
                const recWaStr = Array.isArray(job.whatsapp_recipients)
                  ? job.whatsapp_recipients.join(", ")
                  : "";
                const lastStatus = job.last_run_status || job.last_status || "";
                const lastErr = job.last_run_error || job.last_error || "";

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

                        {(ch === "email" || ch === "both") && (
                          <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-400 text-[10px] font-bold uppercase">
                            E-mail
                          </span>
                        )}
                        {(ch === "whatsapp" || ch === "both") && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px] font-bold uppercase">
                            WhatsApp
                          </span>
                        )}

                        {job.history_report_id && (
                          <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-400 text-[10px] font-bold uppercase">
                            PDF do Histórico
                          </span>
                        )}
                        {lhName && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-[10px] font-bold uppercase">
                            Timbrado: {lhName}
                          </span>
                        )}
                        {lastStatus.startsWith("success") || lastStatus === "sent" ? (
                          <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-400 text-[10px] font-bold uppercase">
                            Último envio OK
                          </span>
                        ) : lastStatus === "error" ? (
                          <span
                            title={lastErr || "Erro no último envio"}
                            className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 text-[10px] font-bold uppercase"
                          >
                            Erro no envio
                          </span>
                        ) : null}
                      </div>

                      <div className="text-xs theme-text-muted font-mono tabular-nums-strict">
                        Todo dia <strong>{String(job.day_of_month).padStart(2, "0")}</strong> às{" "}
                        <strong>
                          {String(job.send_hour).padStart(2, "0")}:
                          {String(job.send_minute).padStart(2, "0")}
                        </strong>{" "}
                        — Modelo: {getTemplateName(job.template_id)}
                      </div>
                      {recEmailStr && (
                        <div className="text-xs theme-text-muted truncate">
                          E-mail: <span className="theme-text-primary">{recEmailStr}</span>
                        </div>
                      )}
                      {recWaStr && (
                        <div className="text-xs theme-text-muted truncate">
                          WhatsApp: <span className="text-emerald-400 font-mono">{recWaStr}</span>
                        </div>
                      )}
                      {lastErr && (
                        <div className="text-[11px] text-red-400 font-mono truncate">{lastErr}</div>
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
                        onClick={() => setDeleteTarget(job)}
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
        open={Boolean(deleteTarget)}
        title="Excluir Agendamento"
        message={
          deleteTarget
            ? `Deseja excluir definitivamente o agendamento de "${getClientName(
                deleteTarget.client_mapping_id
              )}"?`
            : ""
        }
        confirmLabel="Excluir Agendamento"
        busy={deleting}
        onConfirm={confirmDeleteJob}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </>
  );
}