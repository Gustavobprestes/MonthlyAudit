import { useCallback, useEffect, useMemo, useState } from "react";
import type { ToastItem, ToastTone } from "../../../components/ToastStack";
import { apiDownloadPdf, apiFetch } from "../../../lib/api";
import type {
  AuditPayload,
  ClientAccount,
  ClientMapping,
  DashboardTabKey,
  DigisacStatus,
  GmailStatus,
  HistoryRecord,
  ManagedUser,
  PdfLetterhead,
  ReportTemplate,
  WhatsappMessageTemplate,
} from "../../../types/audit";

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: "danger" | "warning";
  onConfirm: () => Promise<void>;
}

interface UseDashboardDataOptions {
  isAdmin: boolean;
  onSwitchTab: (tab: DashboardTabKey) => void;
}

function getDefaultReferenceMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function normalizeClientMapping(client: ClientMapping): ClientMapping {
  const ids =
    Array.isArray(client.bitdefender_company_ids) && client.bitdefender_company_ids.length > 0
      ? client.bitdefender_company_ids
      : client.bitdefender_company_id
        ? [client.bitdefender_company_id]
        : [];
  return {
    ...client,
    bitdefender_company_ids: ids,
    bitdefender_company_id: ids[0] ?? client.bitdefender_company_id ?? null,
  };
}

export function useDashboardData({ isAdmin, onSwitchTab }: UseDashboardDataOptions) {
  const [clients, setClients] = useState<ClientMapping[]>([]);
  const [clientAccounts, setClientAccounts] = useState<ClientAccount[]>([]);
  const [templates, setTemplates] = useState<ReportTemplate[]>([]);
  const [letterheads, setLetterheads] = useState<PdfLetterhead[]>([]);
  const [whatsappTemplates, setWhatsappTemplates] = useState<WhatsappMessageTemplate[]>([]);
  const [digisacStatus, setDigisacStatus] = useState<DigisacStatus | null>(null);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [gmail, setGmail] = useState<GmailStatus | null>(null);
  const [managedUsers, setManagedUsers] = useState<ManagedUser[]>([]);

  const [selectedClientId, setSelectedClientId] = useState<string>("");
  const [referenceMonth, setReferenceMonth] = useState<string>(getDefaultReferenceMonth);
  const [auditData, setAuditData] = useState<AuditPayload | null>(null);
  const [collecting, setCollecting] = useState(false);
  const [collectError, setCollectError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const notify = useCallback((message: string, tone: ToastTone = "info") => {
    const autoTone: ToastTone =
      tone !== "info"
        ? tone
        : /erro|falha|não foi possível|não conseguimos|inválid/i.test(message)
          ? "error"
          : /sucesso|salvo|salva|enviado|conectad|atualizad|ativad|consolidada|criado|agendado|cadastrado|pronto|prontos|carregad|alterado|vinculad/i.test(
                message
              )
            ? "success"
            : /atenção|aviso|desconectad|pausado|removido|removida|excluíd|parcial/i.test(message)
              ? "warning"
              : "info";

    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone: autoTone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const refreshDigisacAndWhatsappTemplates = useCallback(async () => {
    const [dSt, waTpls] = await Promise.all([
      apiFetch<DigisacStatus>("/api/v1/digisac/status").catch(() => null),
      apiFetch<WhatsappMessageTemplate[]>("/api/v1/whatsapp-templates").catch(() => []),
    ]);
    if (dSt) setDigisacStatus(dSt);
    setWhatsappTemplates(waTpls || []);
  }, []);

  useEffect(() => {
    let active = true;
    const loadInitialData = async () => {
      const [cList, accList, tList, hList, lhList, gStatus] = await Promise.all([
        apiFetch<ClientMapping[]>("/api/v1/clients"),
        apiFetch<ClientAccount[]>("/api/v1/client-accounts").catch(() => []),
        apiFetch<ReportTemplate[]>("/api/v1/templates"),
        apiFetch<HistoryRecord[]>("/api/v1/audit/history"),
        apiFetch<PdfLetterhead[]>("/api/v1/letterheads").catch(() => []),
        apiFetch<GmailStatus>("/api/v1/gmail/status").catch(() => null),
      ]);
      if (!active) return;

      setClients((cList || []).map(normalizeClientMapping));
      setClientAccounts(accList || []);
      setTemplates(tList || []);
      setHistory(hList || []);
      setLetterheads(lhList || []);
      if (gStatus) setGmail(gStatus);

      await refreshDigisacAndWhatsappTemplates();

      if (isAdmin) {
        const uList = await apiFetch<ManagedUser[]>("/api/v1/admin/users").catch(() => []);
        if (active) setManagedUsers(uList || []);
      }
    };

    loadInitialData().catch(console.error);
    return () => {
      active = false;
    };
  }, [isAdmin, refreshDigisacAndWhatsappTemplates]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gmailParam = params.get("gmail");
    if (gmailParam === "connected") {
      onSwitchTab("admin");
      notify("Gmail conectado! Você já pode enviar relatórios por e-mail.", "success");
      apiFetch<GmailStatus>("/api/v1/gmail/status")
        .then((st) => setGmail(st))
        .catch(() => {});
      window.history.replaceState({}, "", window.location.pathname);
    } else if (gmailParam === "error") {
      onSwitchTab("admin");
      notify("Não conseguimos conectar seu Gmail. Confira as credenciais e tente novamente.", "error");
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [notify, onSwitchTab]);

  const handleConnectGmail = async () => {
    try {
      const res = await apiFetch<{ auth_url: string }>("/api/v1/gmail/connect");
      window.location.href = res.auth_url;
    } catch (err) {
      notify(err instanceof Error ? err.message : "Não foi possível abrir o login do Gmail.", "error");
    }
  };

  const handleDisconnectGmail = () => {
    setConfirmDialog({
      title: "Desconectar Gmail?",
      message: "Seus envios e agendamentos por e-mail ficarão parados até você conectar de novo.",
      confirmLabel: "Desconectar",
      tone: "warning",
      onConfirm: async () => {
        try {
          await apiFetch("/api/v1/gmail/disconnect", { method: "POST" });
          setGmail((prev) => (prev ? { ...prev, connected: false, connected_at: null } : null));
          notify("Gmail desconectado.", "warning");
        } catch (err) {
          notify(err instanceof Error ? err.message : "Não foi possível desconectar o Gmail.", "error");
        }
      },
    });
  };

  const handleSaveSignature = async (dataUrl: string) => {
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
      notify("Assinatura salva! Ela já entra nos próximos e-mails.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Não foi possível salvar a assinatura.", "error");
    }
  };

  const handleDeleteSignature = () => {
    setConfirmDialog({
      title: "Remover assinatura?",
      message: "Os próximos e-mails serão enviados sem a imagem da sua assinatura.",
      confirmLabel: "Remover",
      onConfirm: async () => {
        try {
          await apiFetch("/api/v1/gmail/signature", { method: "DELETE" });
          setGmail((prev) =>
            prev ? { ...prev, has_signature_card: false, signature_card_data: null } : prev
          );
          notify("Assinatura removida.", "warning");
        } catch (err) {
          notify(err instanceof Error ? err.message : "Não foi possível remover a assinatura.", "error");
        }
      },
    });
  };

  const handleCollect = async () => {
    if (!selectedClientId) return;
    setCollecting(true);
    setCollectError(null);
    onSwitchTab("audit");

    try {
      const data = await apiFetch<AuditPayload>(
        `/api/v1/audit/collect/${selectedClientId}?month=${encodeURIComponent(referenceMonth)}`
      );
      setAuditData(data);

      const warnings = Array.isArray(data.collection_warnings)
        ? (data.collection_warnings as string[])
        : [];
      if (warnings.length > 0) {
        notify(
          `Dados carregados com ${warnings.length} aviso(s). Veja os detalhes no topo da tela.`,
          "warning"
        );
      } else {
        notify("Dados carregados! O relatório já está pronto para revisão.", "success");
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Não foi possível buscar os dados das integrações agora. Tente novamente.";
      setCollectError(message);
      notify(message, "error");
    } finally {
      setCollecting(false);
    }
  };

  const handleExportPdf = async () => {
    if (!auditData) return;
    setExporting(true);
    try {
      const safeName = `Auditoria_SoftlanTI_${auditData.reference_month}_${auditData.client_name.replace(
        /\s+/g,
        "_"
      )}.pdf`;
      await apiDownloadPdf("/api/v1/audit/export-pdf", auditData, safeName);
      const updatedHistory = await apiFetch<HistoryRecord[]>("/api/v1/audit/history");
      setHistory(updatedHistory || []);
      notify("PDF pronto! O download começou e uma cópia ficou salva no Histórico.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Não foi possível gerar o PDF.", "error");
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteHistory = (item: HistoryRecord) => {
    if (!isAdmin) return;
    setConfirmDialog({
      title: "Excluir relatório?",
      message: `Quer mesmo apagar o relatório de "${item.client_name}" (${item.reference_month})? Essa ação não pode ser desfeita.`,
      confirmLabel: "Excluir",
      onConfirm: async () => {
        try {
          await apiFetch(`/api/v1/audit/history/${item.id}`, { method: "DELETE" });
          setHistory((prev) => prev.filter((h) => h.id !== item.id));
          notify("Relatório removido do histórico.", "warning");
        } catch (err) {
          notify(
            err instanceof Error ? err.message : "Não foi possível excluir esse relatório.",
            "error"
          );
        }
      },
    });
  };

  const handleDeleteEcosystem = (client: ClientMapping) => {
    setConfirmDialog({
      title: "Excluir cliente?",
      message: `Quer mesmo remover "${client.display_name}" da sua lista de clientes?`,
      confirmLabel: "Excluir cliente",
      onConfirm: async () => {
        try {
          await apiFetch(`/api/v1/clients/${client.id}`, { method: "DELETE" });
          setClients((prev) => prev.filter((c) => c.id !== client.id));
          if (String(client.id) === selectedClientId) {
            setSelectedClientId("");
            setAuditData(null);
          }
          notify("Cliente removido.", "warning");
        } catch (err) {
          notify(err instanceof Error ? err.message : "Não foi possível excluir o cliente.", "error");
        }
      },
    });
  };

  const handleClientSaved = (savedClient: ClientMapping, isEditing: boolean) => {
    const normalized = normalizeClientMapping(savedClient);
    setClients((prev) => {
      const exists = prev.some((c) => c.id === normalized.id);
      return exists
        ? prev.map((c) => (c.id === normalized.id ? normalized : c))
        : [...prev, normalized];
    });
    setSelectedClientId(String(normalized.id));
    notify(isEditing ? "Cadastro do cliente atualizado!" : "Novo cliente salvo!", "success");
  };

  const handleAccountSaved = (saved: ClientAccount, linkedMappingId: number | null) => {
    setClientAccounts((prev) => {
      const exists = prev.some((a) => a.id === saved.id);
      return exists ? prev.map((a) => (a.id === saved.id ? saved : a)) : [...prev, saved];
    });
    setClients((prev) =>
      prev.map((c) => {
        if (linkedMappingId && c.id === linkedMappingId) {
          return { ...c, client_account_id: saved.id };
        }
        if (c.client_account_id === saved.id && c.id !== linkedMappingId) {
          return { ...c, client_account_id: null };
        }
        return c;
      })
    );
  };

  const handleDeleteAccount = (acc: ClientAccount) => {
    setConfirmDialog({
      title: "Excluir titular?",
      message: `Quer mesmo apagar o cadastro de "${acc.holder_name}"? Os clientes vinculados continuam ativos.`,
      confirmLabel: "Excluir titular",
      onConfirm: async () => {
        try {
          await apiFetch(`/api/v1/client-accounts/${acc.id}`, { method: "DELETE" });
          setClientAccounts((prev) => prev.filter((a) => a.id !== acc.id));
          setClients((prev) =>
            prev.map((c) =>
              c.client_account_id === acc.id ? { ...c, client_account_id: null } : c
            )
          );
          notify("Titular removido.", "warning");
        } catch (err) {
          notify(err instanceof Error ? err.message : "Não foi possível excluir o titular.", "error");
        }
      },
    });
  };

  const handleRoleToggle = async (targetUser: ManagedUser, newRole: "admin" | "user") => {
    try {
      await apiFetch(`/api/v1/admin/users/${targetUser.id}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role: newRole }),
      });
      setManagedUsers((prev) =>
        prev.map((u) => (u.id === targetUser.id ? { ...u, role: newRole } : u))
      );
      notify(
        `Perfil de ${targetUser.name} alterado para ${
          newRole === "admin" ? "Administrador" : "Analista"
        }.`,
        "success"
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Não foi possível alterar a permissão.", "error");
    }
  };

  const handleCreateTemplate = async (payload: {
    name: string;
    show_glpi_tickets: boolean;
    show_glpi_inventory: boolean;
    show_provimento_cnj: boolean;
    show_plantao_obito: boolean;
    show_bitdefender: boolean;
    show_backups: boolean;
    letterhead_id: number | null;
    default_executive_summary: string;
    section_texts?: Record<string, string>;
  }) => {
    try {
      const saved = await apiFetch<ReportTemplate>("/api/v1/templates", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setTemplates((prev) => [...prev, saved]);
      notify(`Modelo "${saved.name}" salvo!`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Não foi possível criar o modelo.", "error");
    }
  };

  const handleUpdateTemplate = async (
    tpl: ReportTemplate,
    updates: {
      name: string;
      show_glpi_tickets: boolean;
      show_glpi_inventory: boolean;
      show_provimento_cnj: boolean;
      show_plantao_obito: boolean;
      show_bitdefender: boolean;
      show_backups: boolean;
      letterhead_id: number | null;
      default_executive_summary: string;
      section_texts?: Record<string, string>;
    }
  ) => {
    try {
      const updated = await apiFetch<ReportTemplate>(`/api/v1/templates/${tpl.id}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
      setTemplates((prev) => prev.map((t) => (t.id === tpl.id ? updated : t)));
      notify(`Modelo "${updated.name}" atualizado!`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Não foi possível atualizar o modelo.", "error");
    }
  };

  const handleDeleteTemplate = (tpl: ReportTemplate) => {
    setConfirmDialog({
      title: "Excluir modelo?",
      message: `Quer mesmo apagar o modelo "${tpl.name}"?`,
      confirmLabel: "Excluir",
      onConfirm: async () => {
        try {
          await apiFetch(`/api/v1/templates/${tpl.id}`, { method: "DELETE" });
          setTemplates((prev) => prev.filter((t) => t.id !== tpl.id));
          notify("Modelo removido.", "warning");
        } catch (err) {
          notify(err instanceof Error ? err.message : "Não foi possível excluir o modelo.", "error");
        }
      },
    });
  };

  const handleCreateLetterhead = async (payload: {
    name: string;
    image_data: string;
    margin_top_mm: number;
    margin_bottom_mm: number;
    hide_default_header: boolean;
    hide_default_footer: boolean;
  }) => {
    try {
      const created = await apiFetch<PdfLetterhead>("/api/v1/letterheads", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setLetterheads((prev) => [...prev, created]);
      notify(`Papel timbrado "${created.name}" salvo!`, "success");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Não foi possível salvar o papel timbrado.",
        "error"
      );
    }
  };

  const handleDeleteLetterhead = (lh: PdfLetterhead) => {
    setConfirmDialog({
      title: "Excluir papel timbrado?",
      message: `Quer mesmo apagar o papel timbrado "${lh.name}"?`,
      confirmLabel: "Excluir",
      onConfirm: async () => {
        try {
          await apiFetch(`/api/v1/letterheads/${lh.id}`, { method: "DELETE" });
          setLetterheads((prev) => prev.filter((item) => item.id !== lh.id));
          setAuditData((prev) =>
            prev && prev.letterhead_id === lh.id ? { ...prev, letterhead_id: null } : prev
          );
          notify("Papel timbrado removido.", "warning");
        } catch (err) {
          notify(
            err instanceof Error ? err.message : "Não foi possível excluir o papel timbrado.",
            "error"
          );
        }
      },
    });
  };

  const executeConfirmDialog = async () => {
    if (!confirmDialog) return;
    setConfirmBusy(true);
    try {
      await confirmDialog.onConfirm();
      setConfirmDialog(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const enrichedClientsWithHolders = useMemo(() => {
    return clients.map((c) => {
      const holder =
        (c.client_account_id
          ? clientAccounts.find((a) => a.id === c.client_account_id)
          : clientAccounts.find((a) => a.glpi_entity_id === c.glpi_entity_id)) || null;
      return { ...c, client_account: holder };
    });
  }, [clients, clientAccounts]);

  const mappedHistoryItemsForWhatsapp = useMemo(() => {
    return history.map((h) => {
      const cm = enrichedClientsWithHolders.find((c) => c.id === h.client_mapping_id);
      return {
        id: h.id,
        client_mapping_id: h.client_mapping_id,
        client_display_name: h.client_name,
        holder_name: cm?.client_account?.holder_name || null,
        reference_month: h.reference_month,
        generated_by_email: h.generated_by,
        sha256_hash: h.sha256_hash,
        created_at: h.created_at || new Date().toISOString(),
      };
    });
  }, [history, enrichedClientsWithHolders]);

  return {
    clients,
    clientAccounts,
    templates,
    letterheads,
    whatsappTemplates,
    digisacStatus,
    history,
    gmail,
    managedUsers,
    enrichedClientsWithHolders,
    mappedHistoryItemsForWhatsapp,
    selectedClientId,
    setSelectedClientId,
    referenceMonth,
    setReferenceMonth,
    auditData,
    setAuditData,
    collecting,
    collectError,
    exporting,
    setExporting,
    toasts,
    notify,
    dismissToast,
    confirmDialog,
    confirmBusy,
    closeConfirmDialog: () => {
      if (!confirmBusy) setConfirmDialog(null);
    },
    executeConfirmDialog,
    refreshDigisacAndWhatsappTemplates,
    handleConnectGmail,
    handleDisconnectGmail,
    handleSaveSignature,
    handleDeleteSignature,
    handleCollect,
    handleExportPdf,
    handleDeleteHistory,
    handleDeleteEcosystem,
    handleClientSaved,
    handleAccountSaved,
    handleDeleteAccount,
    handleRoleToggle,
    handleCreateTemplate,
    handleUpdateTemplate,
    handleDeleteTemplate,
    handleCreateLetterhead,
    handleDeleteLetterhead,
  };
}