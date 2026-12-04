import { useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Image as ImageIcon,
  ImagePlus,
  Link2,
  Mail,
  ShieldCheck,
  Trash2,
  Unlink,
  User as UserIcon,
  UserCog,
} from "lucide-react";
import type { ToastTone } from "../../../components/ToastStack";
import { pageTransitionVariants } from "../../../lib/motion";
import type { GmailStatus, ManagedUser, UserProfile } from "../../../types/audit";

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
  onNotify,
}: AdminTabProps) {
  const [uploadingSignature, setUploadingSignature] = useState(false);
  const signatureInputRef = useRef<HTMLInputElement>(null);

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

      {/* 3. Cartão de Assinatura Corporativa no E-mail */}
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

      {/* 4. Permissões de Usuários (Exclusivo Administradores) */}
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