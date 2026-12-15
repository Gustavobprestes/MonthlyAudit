import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Download,
  FileSpreadsheet,
  History,
  Image as ImageIcon,
  ImagePlus,
  KeyRound,
  Link2,
  Loader2,
  Mail,
  PlugZap,
  RefreshCw,
  Save,
  Scale,
  ShieldCheck,
  Trash2,
  Unlink,
  User as UserIcon,
  UserCog,
  UserX,
} from "lucide-react";
import { AnimatedSelect } from "../../../components/AnimatedSelect";
import { ConfirmModal } from "../../../components/ConfirmModal";
import { WhatsAppIcon } from "../../../components/SoftlanSystemIcons";
import type { ToastTone } from "../../../components/ToastStack";
import { apiFetch } from "../../../lib/api";
import { pageTransitionVariants } from "../../../lib/motion";
import type {
  ClientAccount,
  DigisacConfig,
  DigisacServiceItem,
  GmailStatus,
  LgpdAnonymizeResult,
  LgpdRetentionPurgeResult,
  ManagedUser,
  SecurityAuditLogItem,
  UserProfile,
} from "../../../types/audit";

interface AdminTabProps {
  user: UserProfile;
  isAdmin: boolean;
  gmail: GmailStatus | null;
  managedUsers: ManagedUser[];
  clientAccounts?: ClientAccount[];
  onConnectGmail: () => Promise<void>;
  onDisconnectGmail: () => void;
  onSaveSignature: (dataUrl: string) => Promise<void>;
  onDeleteSignature: () => void;
  onRoleToggle: (targetUser: ManagedUser, newRole: "admin" | "user") => void;
  onRefreshDigisac?: () => Promise<void>;
  onNotify: (msg: string, tone?: ToastTone) => void;
}

const ACTION_LABELS: Record<string, string> = {
  login_google: "Entrada via Google",
  accept_internal_terms: "Ciência dos termos LGPD",
  update_role: "Alteração de permissão",
  export_pdf: "Relatório PDF gerado",
  reprint_pdf: "Segunda via baixada",
  delete_history: "Histórico excluído",
  send_email: "Envio por e-mail",
  gmail_connected: "Gmail conectado",
  gmail_disconnected: "Gmail desconectado",
  create_schedule: "Agendamento criado",
  update_schedule: "Agendamento atualizado",
  delete_schedule: "Agendamento excluído",
  delete_client_account: "Cadastro de titular removido",
  export_holder_data: "Exportação de dados (Art. 18)",
  anonymize_holder_data: "Anonimização de titular (Art. 18)",
  purge_expired_retention: "Limpeza por retenção (Art. 16)",
};

export function AdminTab({
  user,
  isAdmin,
  gmail,
  managedUsers,
  clientAccounts = [],
  onConnectGmail,
  onDisconnectGmail,
  onSaveSignature,
  onDeleteSignature,
  onRoleToggle,
  onRefreshDigisac,
  onNotify,
}: AdminTabProps) {
  const [uploadingSignature, setUploadingSignature] = useState(false);
  const signatureInputRef = useRef<HTMLInputElement>(null);

  const gmailWarning = gmail?.status_warning || null;

  // Estado da Integração Digisac (WhatsApp)
  const [digisacConfig, setDigisacConfig] = useState<DigisacConfig | null>(null);
  const [digisacUrl, setDigisacUrl] = useState("https://softlanti.digisac.app");
  const [digisacToken, setDigisacToken] = useState("");
  const [digisacServiceId, setDigisacServiceId] = useState("");
  const [digisacServiceName, setDigisacServiceName] = useState("");
  const [digisacEnabled, setDigisacEnabled] = useState(true);
  const [digisacServices, setDigisacServices] = useState<DigisacServiceItem[]>([]);
  const [testingDigisac, setTestingDigisac] = useState(false);
  const [savingDigisac, setSavingDigisac] = useState(false);

  // Estado de Governança LGPD & Auditoria
  const [selectedHolderId, setSelectedHolderId] = useState<string>("");
  const [exportingHolder, setExportingHolder] = useState(false);
  const [anonymizingHolder, setAnonymizingHolder] = useState(false);
  const [confirmAnonymizeOpen, setConfirmAnonymizeOpen] = useState(false);

  const [retentionMonths, setRetentionMonths] = useState<string>("24");
  const [purgingRetention, setPurgingRetention] = useState(false);
  const [confirmPurgeOpen, setConfirmPurgeOpen] = useState(false);

  const [auditLogs, setAuditLogs] = useState<SecurityAuditLogItem[]>([]);
  const [loadingAuditLogs, setLoadingAuditLogs] = useState(false);

  const loadDigisacConfig = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const data = await apiFetch<DigisacConfig>("/api/v1/admin/digisac/config");
      setDigisacConfig(data);
      setDigisacUrl(data.base_url || "https://softlanti.digisac.app");
      setDigisacServiceId(data.default_service_id || "");
      setDigisacServiceName(data.default_service_name || "");
      setDigisacEnabled(data.is_enabled);
    } catch {
      // ignora caso ainda não configurado
    }
  }, [isAdmin]);

  const loadAuditLogs = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingAuditLogs(true);
    try {
      const rows = await apiFetch<SecurityAuditLogItem[]>("/api/v1/lgpd/audit-logs?limit=60");
      setAuditLogs(rows || []);
    } catch {
      // falha silenciosa na listagem inicial
    } finally {
      setLoadingAuditLogs(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadDigisacConfig();
    loadAuditLogs();
  }, [loadDigisacConfig, loadAuditLogs]);

  const handleTestDigisac = async () => {
    setTestingDigisac(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        message: string;
        services: DigisacServiceItem[];
      }>("/api/v1/admin/digisac/test", {
        method: "POST",
        body: JSON.stringify({
          base_url: digisacUrl.trim(),
          api_token: digisacToken.trim() || null,
          default_service_id: digisacServiceId || null,
          default_service_name: digisacServiceName || null,
          is_enabled: digisacEnabled,
        }),
      });
      if (res.ok) {
        setDigisacServices(res.services || []);
        if (!digisacServiceId && res.services?.length > 0) {
          setDigisacServiceId(res.services[0].id);
          setDigisacServiceName(res.services[0].name);
        }
        onNotify(res.message, "success");
      } else {
        onNotify(res.message, "error");
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Não foi possível testar a conexão com o Digisac.",
        "error"
      );
    } finally {
      setTestingDigisac(false);
    }
  };

  const handleSaveDigisac = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDigisac(true);
    try {
      const selectedSrv = digisacServices.find((s) => s.id === digisacServiceId);
      const saved = await apiFetch<DigisacConfig>("/api/v1/admin/digisac/config", {
        method: "PUT",
        body: JSON.stringify({
          base_url: digisacUrl.trim(),
          api_token: digisacToken.trim() || null,
          default_service_id: digisacServiceId || null,
          default_service_name: selectedSrv?.name || digisacServiceName || null,
          is_enabled: digisacEnabled,
        }),
      });
      setDigisacConfig(saved);
      setDigisacToken("");
      onNotify("Vínculo com o Digisac salvo com sucesso!", "success");
      await onRefreshDigisac?.();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Não foi possível salvar a configuração agora.",
        "error"
      );
    } finally {
      setSavingDigisac(false);
    }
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
      onNotify("A imagem do cartão de assinatura deve ter no máximo 2 MB.", "warning");
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || "");
      setUploadingSignature(true);
      try {
        await onSaveSignature(dataUrl);
      } finally {
        setUploadingSignature(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const selectedHolder = clientAccounts.find((a) => String(a.id) === selectedHolderId) || null;

  const handleExportHolderLgpd = async () => {
    if (!selectedHolder) {
      onNotify("Selecione um titular para exportar os dados.", "warning");
      return;
    }
    setExportingHolder(true);
    try {
      const pkg = await apiFetch<Record<string, unknown>>(
        `/api/v1/lgpd/holders/${selectedHolder.id}/export`
      );
      const blob = new Blob([JSON.stringify(pkg, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `dossie-lgpd-titular-${selectedHolder.id}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      onNotify("Dossiê de dados do titular exportado!", "success");
      await loadAuditLogs();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Não foi possível exportar os dados agora.",
        "error"
      );
    } finally {
      setExportingHolder(false);
    }
  };

  const handleConfirmAnonymizeHolder = async () => {
    if (!selectedHolder) return;
    setAnonymizingHolder(true);
    try {
      await apiFetch<LgpdAnonymizeResult>(
        `/api/v1/lgpd/holders/${selectedHolder.id}/anonymize`,
        { method: "POST" }
      );
      onNotify("Dados pessoais do titular anonimizados com sucesso.", "success");
      setConfirmAnonymizeOpen(false);
      setSelectedHolderId("");
      await loadAuditLogs();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Não foi possível anonimizar o cadastro agora.",
        "error"
      );
    } finally {
      setAnonymizingHolder(false);
    }
  };

  const handleConfirmRetentionPurge = async () => {
    setPurgingRetention(true);
    try {
      const res = await apiFetch<LgpdRetentionPurgeResult>("/api/v1/lgpd/retention/purge", {
        method: "POST",
        body: JSON.stringify({
          retention_months: Number(retentionMonths) || 24,
        }),
      });
      const totalRemoved =
        res.deleted_history + res.deleted_whatsapp_logs + res.deleted_audit_logs;
      onNotify(
        totalRemoved > 0
          ? `Limpeza concluída: ${totalRemoved} registro(s) antigo(s) removido(s).`
          : "Nenhum registro excedeu o prazo de retenção selecionado.",
        "success"
      );
      setConfirmPurgeOpen(false);
      await loadAuditLogs();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Não foi possível executar a limpeza agora.",
        "error"
      );
    } finally {
      setPurgingRetention(false);
    }
  };

  return (
    <>
      <motion.div
        key="tab-admin"
        variants={pageTransitionVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        className="space-y-6 w-full"
      >
        {/* 1. Resumo da Conta Logada */}
        <section className="squircle-card p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl theme-accent-bg flex items-center justify-center font-black text-sm uppercase shrink-0 shadow-lg">
              {user.name.slice(0, 2)}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold">{user.name}</h2>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    isAdmin ? "theme-accent-bg" : "theme-pill"
                  }`}
                >
                  {isAdmin ? (
                    <>
                      <Crown className="w-3 h-3" /> Administrador
                    </>
                  ) : (
                    <>
                      <UserIcon className="w-3 h-3" /> Analista emissor
                    </>
                  )}
                </span>
              </div>
              <p className="text-xs font-mono theme-text-muted mt-0.5">{user.sub}</p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl theme-pill text-xs font-mono">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>Sessão autenticada • Softlan TI</span>
          </div>
        </section>

        {/* 2. Vínculo Gmail OAuth do Perfil */}
        <section className="squircle-card p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="h-11 w-11 rounded-2xl theme-pill flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5 theme-accent-text" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold">
                  Vínculo Gmail para envio de relatórios ({gmail?.email || user.sub})
                </h3>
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
                Autoriza o disparo manual e agendado de dossiês PDF usando sua própria conta Google
                corporativa (escopo restrito <code>gmail.send</code>).
              </p>
              {gmailWarning && (
                <p className="text-xs text-amber-400 font-medium mt-1">{gmailWarning}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {gmail?.connected ? (
              <button
                type="button"
                onClick={onDisconnectGmail}
                className="ui-btn ui-btn-secondary text-red-500"
              >
                <Unlink className="w-4 h-4" />
                Desconectar Gmail
              </button>
            ) : (
              <button type="button" onClick={onConnectGmail} className="ui-btn theme-accent-bg">
                <Link2 className="w-4 h-4" />
                Conectar conta Gmail
              </button>
            )}
          </div>
        </section>

        {/* 3. Vínculo Digisac API para Envio de Relatórios via WhatsApp */}
        {isAdmin && (
          <form onSubmit={handleSaveDigisac} className="squircle-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="h-11 w-11 rounded-2xl theme-pill flex items-center justify-center shrink-0">
                  <WhatsAppIcon size={20} className="text-emerald-500" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm sm:text-base font-bold">
                      Vínculo Digisac (envio de relatórios via WhatsApp)
                    </h3>
                    {digisacConfig?.has_token && digisacConfig?.is_enabled ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-500 text-[10px] font-bold uppercase">
                        <CheckCircle2 className="w-3 h-3" /> Ativo ({digisacConfig.masked_token})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-500 text-[10px] font-bold uppercase">
                        <AlertTriangle className="w-3 h-3" /> Aguardando token
                      </span>
                    )}
                  </div>
                  <p className="text-xs theme-text-muted mt-0.5">
                    Conecta a plataforma à instância <code>softlanti.digisac.app</code> para envio
                    direto de PDFs sem abertura de ticket na fila de atendimento.
                  </p>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={digisacEnabled}
                  onChange={(e) => setDigisacEnabled(e.target.checked)}
                  className="rounded accent-emerald-500"
                />
                Integração ativa
              </label>
            </div>

            <div className="grid md:grid-cols-12 gap-4 pt-1">
              <div className="md:col-span-4">
                <label className="block text-xs font-semibold mb-1.5">URL da instância Digisac</label>
                <input
                  type="url"
                  required
                  value={digisacUrl}
                  onChange={(e) => setDigisacUrl(e.target.value)}
                  placeholder="https://softlanti.digisac.app"
                  className="w-full ui-control font-mono text-xs"
                />
              </div>

              <div className="md:col-span-5">
                <label className="block text-xs font-semibold mb-1.5 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-emerald-500" />
                  Token de acesso pessoal (Bearer Token)
                </label>
                <input
                  type="password"
                  value={digisacToken}
                  onChange={(e) => setDigisacToken(e.target.value)}
                  placeholder={
                    digisacConfig?.has_token
                      ? "Deixe em branco para manter o token salvo ou cole um novo"
                      : "Cole o token gerado em Configurações > Tokens no Digisac"
                  }
                  className="w-full ui-control font-mono text-xs"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold mb-1.5">
                  Conexão WhatsApp padrão
                </label>
                {digisacServices.length > 0 ? (
                  <AnimatedSelect
                    value={digisacServiceId}
                    onChange={(val) => {
                      setDigisacServiceId(val);
                      const srv = digisacServices.find((s) => s.id === val);
                      setDigisacServiceName(srv?.name || "");
                    }}
                    searchable={false}
                    options={digisacServices.map((srv) => ({
                      value: srv.id,
                      label: srv.name,
                      sublabel: srv.status || "ativo",
                    }))}
                  />
                ) : (
                  <div className="ui-control flex items-center text-xs theme-text-muted truncate">
                    {digisacServiceName || "Automática (1ª conexão ativa)"}
                  </div>
                )}
              </div>
            </div>

            <div
              className="pt-3 border-t flex flex-wrap items-center justify-end gap-2.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <button
                type="button"
                disabled={testingDigisac}
                onClick={handleTestDigisac}
                className="ui-btn ui-btn-sm ui-btn-secondary"
              >
                {testingDigisac ? (
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
                ) : (
                  <PlugZap className="w-4 h-4 text-emerald-500" />
                )}
                {testingDigisac ? "Testando..." : "Testar conexões"}
              </button>

              <button
                type="submit"
                disabled={savingDigisac}
                className="ui-btn ui-btn-sm theme-accent-bg"
              >
                {savingDigisac ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                {savingDigisac ? "Salvando..." : "Salvar vínculo"}
              </button>
            </div>
          </form>
        )}

        {/* 4. Cartão de Assinatura Corporativa no E-mail */}
        <section className="squircle-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl theme-pill flex items-center justify-center shrink-0">
                <ImageIcon className="w-5 h-5 theme-accent-text" />
              </div>
              <div>
                <h3 className="text-sm font-bold">Cartão de assinatura corporativa (e-mail)</h3>
                <p className="text-xs theme-text-muted">
                  Envie sua assinatura visual (PNG, JPG ou WebP até 2 MB) para incluí-la
                  automaticamente no corpo dos e-mails enviados.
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
                    ? "Trocar assinatura"
                    : "Enviar assinatura"}
              </button>

              {gmail?.signature_card_data && (
                <button
                  type="button"
                  onClick={onDeleteSignature}
                  className="ui-btn ui-btn-sm ui-btn-secondary px-2.5 text-red-500 hover:bg-red-500/20"
                  title="Remover cartão de assinatura"
                  aria-label="Remover cartão de assinatura"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {gmail?.signature_card_data ? (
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
          ) : (
            <p className="text-xs theme-text-muted">
              Nenhum cartão de assinatura salvo para este perfil ainda.
            </p>
          )}
        </section>

        {/* 5. Permissões de Usuários (Exclusivo Administradores) */}
        {isAdmin && (
          <section className="squircle-card p-5 sm:p-6 space-y-4">
            <div>
              <h3 className="text-lg font-bold flex items-center gap-2">
                <UserCog className="w-5 h-5 theme-accent-text" />
                Permissões de usuários e acessos ({managedUsers.length})
              </h3>
              <p className="text-xs theme-text-muted">
                Usuários padrão emitem e enviam relatórios. Administradores gerenciam clientes,
                titulares, personalização de PDFs e governança LGPD.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead
                  className="border-b theme-text-muted font-mono text-[10px] uppercase"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <tr>
                    <th className="py-2.5 pr-4">Usuário</th>
                    <th className="py-2.5 pr-4">E-mail corporativo</th>
                    <th className="py-2.5 pr-4">Nível de acesso</th>
                    <th className="py-2.5 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-current/10">
                  {managedUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-[var(--bg-hover)] transition-colors">
                      <td className="py-3 pr-4 font-bold whitespace-nowrap">{u.name}</td>
                      <td className="py-3 pr-4 font-mono theme-text-muted whitespace-nowrap">
                        {u.email}
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                            u.role === "admin" ? "theme-accent-bg" : "theme-pill"
                          }`}
                        >
                          {u.role === "admin" ? "Administrador" : "Usuário emissor"}
                        </span>
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        {u.is_env_locked ? (
                          <span className="text-[11px] font-mono theme-text-muted">
                            Root Admin protegido
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onRoleToggle(u, u.role === "admin" ? "user" : "admin")}
                            className="ui-btn ui-btn-sm ui-btn-secondary"
                          >
                            {u.role === "admin" ? "Alterar para usuário" : "Promover a admin"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 6. Governança LGPD, Direitos do Titular e Trilha de Auditoria */}
        {isAdmin && (
          <section className="squircle-card p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <Scale className="w-5 h-5 text-emerald-500" />
                  Governança LGPD e trilha de auditoria
                </h3>
                <p className="text-xs theme-text-muted mt-0.5">
                  Atenda solicitações de acesso ou anonimização de titulares (Art. 18), aplique o
                  prazo de guarda de dados (Art. 16) e acompanhe os registros de segurança.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full theme-pill text-[11px] font-mono text-emerald-400">
                Lei nº 13.709/2018
              </span>
            </div>

            <div className="grid lg:grid-cols-12 gap-4">
              {/* Direitos do Titular (7 colunas) */}
              <div
                className="lg:col-span-7 p-4 rounded-2xl border space-y-3"
                style={{
                  backgroundColor: "var(--bg-elevated, #161c2a)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="text-xs font-bold flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 theme-accent-text" />
                  <span>Direitos do titular (acesso e anonimização)</span>
                </div>
                <p className="text-xs theme-text-muted leading-relaxed">
                  Exporte todos os dados cadastrais e históricos vinculados a um titular em JSON ou
                  anonimize o registro após o encerramento do contrato.
                </p>

                <div className="space-y-3">
                  <AnimatedSelect
                    value={selectedHolderId}
                    onChange={setSelectedHolderId}
                    placeholder="Selecione um titular cadastrado..."
                    options={clientAccounts.map((acc) => ({
                      value: String(acc.id),
                      label: acc.holder_name,
                      sublabel: acc.cns_code
                        ? `CNS ${acc.cns_code} • ${acc.registry_class || "Serventia"}`
                        : acc.document_number || acc.registry_class || "Cliente",
                    }))}
                  />

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={!selectedHolder || exportingHolder}
                      onClick={handleExportHolderLgpd}
                      className="ui-btn ui-btn-sm ui-btn-secondary disabled:opacity-50"
                    >
                      {exportingHolder ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4 theme-accent-text" />
                      )}
                      {exportingHolder ? "Exportando..." : "Exportar dados (JSON)"}
                    </button>

                    <button
                      type="button"
                      disabled={!selectedHolder || anonymizingHolder}
                      onClick={() => setConfirmAnonymizeOpen(true)}
                      className="ui-btn ui-btn-sm ui-btn-secondary text-red-500 hover:bg-red-500/20 disabled:opacity-50"
                    >
                      <UserX className="w-4 h-4" />
                      Anonimizar titular
                    </button>
                  </div>
                </div>
              </div>

              {/* Política de Retenção (5 colunas) */}
              <div
                className="lg:col-span-5 p-4 rounded-2xl border flex flex-col justify-between gap-3"
                style={{
                  backgroundColor: "var(--bg-elevated, #161c2a)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="space-y-2">
                  <div className="text-xs font-bold flex items-center gap-2">
                    <History className="w-4 h-4 text-amber-400" />
                    <span>Prazo de guarda e limpeza periódica</span>
                  </div>
                  <p className="text-xs theme-text-muted leading-relaxed">
                    Remove relatórios antigos e logs de envio anteriores à janela de retenção
                    contratual.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <AnimatedSelect
                    value={retentionMonths}
                    onChange={setRetentionMonths}
                    searchable={false}
                    options={[
                      { value: "12", label: "Manter últimos 12 meses" },
                      { value: "24", label: "Manter últimos 24 meses (Padrão)" },
                      { value: "36", label: "Manter últimos 36 meses" },
                      { value: "60", label: "Manter últimos 60 meses" },
                    ]}
                  />

                  <button
                    type="button"
                    disabled={purgingRetention}
                    onClick={() => setConfirmPurgeOpen(true)}
                    className="ui-btn ui-btn-sm ui-btn-secondary w-full justify-center text-amber-400"
                  >
                    <Trash2 className="w-4 h-4" />
                    {purgingRetention ? "Limpando..." : "Executar limpeza por retenção"}
                  </button>
                </div>
              </div>
            </div>

            {/* Trilha Persistente de Auditoria */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider theme-text-muted">
                  Trilha persistente de auditoria ({auditLogs.length} registros recentes)
                </h4>
                <button
                  type="button"
                  disabled={loadingAuditLogs}
                  onClick={loadAuditLogs}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold theme-accent-text hover:underline cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingAuditLogs ? "animate-spin" : ""}`} />
                  Atualizar registros
                </button>
              </div>

              <div className="overflow-x-auto max-h-72 overflow-y-auto rounded-2xl border border-current/10">
                <table className="w-full text-left text-xs tabular-nums-strict">
                  <thead
                    className="border-b theme-text-muted font-mono text-[10px] uppercase sticky top-0"
                    style={{
                      backgroundColor: "var(--bg-elevated, #161c2a)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <tr>
                      <th className="py-2.5 px-3">Data e hora</th>
                      <th className="py-2.5 px-3">Responsável</th>
                      <th className="py-2.5 px-3">Evento</th>
                      <th className="py-2.5 px-3">Referência</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-current/10">
                    {auditLogs.map((item) => (
                      <tr key={item.id} className="hover:bg-[var(--bg-hover)] transition-colors">
                        <td className="py-2.5 px-3 font-mono theme-text-muted whitespace-nowrap">
                          {new Date(item.created_at).toLocaleString("pt-BR")}
                        </td>
                        <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                          {item.actor_email}
                        </td>
                        <td className="py-2.5 px-3 font-semibold whitespace-nowrap">
                          {ACTION_LABELS[item.action] || item.action}
                        </td>
                        <td className="py-2.5 px-3 font-mono theme-text-muted whitespace-nowrap">
                          {item.resource_type
                            ? `${item.resource_type}${item.resource_id ? ` #${item.resource_id}` : ""}`
                            : "—"}
                        </td>
                      </tr>
                    ))}
                    {auditLogs.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-6 text-center theme-text-muted">
                          Nenhum evento registrado na trilha persistente até o momento.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </motion.div>

      <ConfirmModal
        open={confirmAnonymizeOpen}
        title={
          selectedHolder
            ? `Anonimizar dados de ${selectedHolder.holder_name}?`
            : "Anonimizar titular?"
        }
        message="Essa ação substitui permanentemente nome, documento, CNS, endereço, e-mails e telefones por registros anonimizados e não pode ser desfeita."
        confirmLabel="Anonimizar titular"
        busy={anonymizingHolder}
        onConfirm={handleConfirmAnonymizeHolder}
        onClose={() => {
          if (!anonymizingHolder) setConfirmAnonymizeOpen(false);
        }}
      />

      <ConfirmModal
        open={confirmPurgeOpen}
        title="Excluir registros fora do prazo de retenção?"
        message={`Relatórios históricos e logs anteriores a ${retentionMonths} meses serão removidos definitivamente do banco de dados.`}
        confirmLabel="Excluir registros antigos"
        busy={purgingRetention}
        onConfirm={handleConfirmRetentionPurge}
        onClose={() => {
          if (!purgingRetention) setConfirmPurgeOpen(false);
        }}
      />
    </>
  );
}