import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Image as ImageIcon,
  ImagePlus,
  KeyRound,
  Link2,
  Loader2,
  Mail,
  PlugZap,
  Save,
  ShieldCheck,
  Trash2,
  Unlink,
  User as UserIcon,
  UserCog,
} from "lucide-react";
import { AnimatedSelect } from "../../../components/AnimatedSelect";
import { WhatsAppIcon } from "../../../components/SoftlanSystemIcons";
import type { ToastTone } from "../../../components/ToastStack";
import { apiFetch } from "../../../lib/api";
import { pageTransitionVariants } from "../../../lib/motion";
import type {
  DigisacConfig,
  DigisacServiceItem,
  GmailStatus,
  ManagedUser,
  UserProfile,
} from "../../../types/audit";

interface AdminTabProps {
  user: UserProfile;
  isAdmin: boolean;
  gmail: GmailStatus | null;
  managedUsers: ManagedUser[];
  onConnectGmail: () => Promise<void>;
  onDisconnectGmail: () => void;
  onSaveSignature: (dataUrl: string) => Promise<void>;
  onDeleteSignature: () => void;
  onRoleToggle: (targetUser: ManagedUser, newRole: "admin" | "user") => void;
  onRefreshDigisac?: () => Promise<void>;
  onNotify: (msg: string, tone?: ToastTone) => void;
}

export function AdminTab({
  user,
  isAdmin,
  gmail,
  managedUsers,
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

  useEffect(() => {
    loadDigisacConfig();
  }, [loadDigisacConfig]);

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
        err instanceof Error ? err.message : "Falha ao testar conexão com o Digisac.",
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
      onNotify("Vínculo com o Digisac (WhatsApp) salvo com sucesso!", "success");
      await onRefreshDigisac?.();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Erro ao salvar configuração Digisac.",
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

  return (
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
                    <UserIcon className="w-3 h-3" /> Analista Emissor
                  </>
                )}
              </span>
            </div>
            <p className="text-xs font-mono theme-text-muted mt-0.5">{user.sub}</p>
          </div>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl theme-pill text-xs font-mono">
          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>Sessão Autenticada • Softlan TI</span>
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
                Vínculo Gmail para Envio de Relatórios ({gmail?.email || user.sub})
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
              Conectar Conta Gmail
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
                    Vínculo Digisac (Envio de Relatórios via WhatsApp)
                  </h3>
                  {digisacConfig?.has_token && digisacConfig?.is_enabled ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-500 text-[10px] font-bold uppercase">
                      <CheckCircle2 className="w-3 h-3" /> Ativo ({digisacConfig.masked_token})
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-500 text-[10px] font-bold uppercase">
                      <AlertTriangle className="w-3 h-3" /> Aguardando Token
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
              Integração Ativa
            </label>
          </div>

          <div className="grid md:grid-cols-12 gap-4 pt-1">
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold mb-1.5">URL da Instância Digisac</label>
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
                Token de Acesso Pessoal (Bearer Token)
              </label>
              <input
                type="password"
                value={digisacToken}
                onChange={(e) => setDigisacToken(e.target.value)}
                placeholder={
                  digisacConfig?.has_token
                    ? "Deixe em branco para manter o token salvo ou cole um novo"
                    : "Cole o Token gerado em Configurações > Tokens no Digisac"
                }
                className="w-full ui-control font-mono text-xs"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold mb-1.5">
                Conexão WhatsApp Padrão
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
              {testingDigisac ? "Testando..." : "Testar & Listar Conexões"}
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
              {savingDigisac ? "Salvando..." : "Salvar Vínculo Digisac"}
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
              <h3 className="text-sm font-bold">Cartão de Assinatura Corporativa (E-mail)</h3>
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
                  ? "Trocar Assinatura"
                  : "Enviar Assinatura (PNG/JPG)"}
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
              Permissões de Usuários &amp; Acessos ({managedUsers.length})
            </h3>
            <p className="text-xs theme-text-muted">
              Usuários padrão emitem e enviam relatórios. Administradores gerenciam ecossistemas,
              titulares, personalização de PDFs e permissões.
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
                  <th className="py-2.5 pr-4">E-mail Corporativo</th>
                  <th className="py-2.5 pr-4">Nível de Acesso</th>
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
                        {u.role === "admin" ? "Administrador" : "Usuário Emissor"}
                      </span>
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      {u.is_env_locked ? (
                        <span className="text-[11px] font-mono theme-text-muted">
                          Root Admin Protegido
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onRoleToggle(u, u.role === "admin" ? "user" : "admin")}
                          className="ui-btn ui-btn-sm ui-btn-secondary"
                        >
                          {u.role === "admin" ? "Alterar para Usuário" : "Promover a Admin"}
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
    </motion.div>
  );
}