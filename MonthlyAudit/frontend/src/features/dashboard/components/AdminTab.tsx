import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Filter,
  HardDrive,
  Pencil,
  Plus,
  Search,
  Shield,
  Ticket,
  Trash2,
  UserCog,
} from "lucide-react";
import { EmptyAuditStudioIllustration } from "../../../components/SoftlanSystemIcons";
import { normalizeSearch } from "../constants";
import type { ClientMapping, ManagedUser } from "../../../types/audit";

interface AdminTabProps {
  clients: ClientMapping[];
  managedUsers: ManagedUser[];
  onOpenAudit: (clientId: string) => void;
  onCreateClient: () => void;
  onEditClient: (client: ClientMapping) => void;
  onDeleteClient: (client: ClientMapping) => void;
  onRoleToggle: (targetUser: ManagedUser, newRole: "admin" | "user") => void;
}

export function AdminTab({
  clients,
  managedUsers,
  onOpenAudit,
  onCreateClient,
  onEditClient,
  onDeleteClient,
  onRoleToggle,
}: AdminTabProps) {
  const [adminEcoSearch, setAdminEcoSearch] = useState("");
  const [adminCnjOnly, setAdminCnjOnly] = useState(false);

  const filteredAdminClients = useMemo(() => {
    const term = normalizeSearch(adminEcoSearch);
    return clients.filter((c) => {
      if (adminCnjOnly && !c.is_cartorio) return false;
      if (!term) return true;
      const haystack = normalizeSearch(
        `${c.display_name} ${c.glpi_entity_id} ${c.bitdefender_company_id || ""} ${c.zabbix_host_slug || ""}`
      );
      return term.split(/\s+/).every((token) => haystack.includes(token));
    });
  }, [clients, adminEcoSearch, adminCnjOnly]);

  return (
    <motion.div
      key="tab-admin"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      className="space-y-8 w-full"
    >
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">Gestão de Ecossistemas (Banco de Dados)</h2>
            <p className="text-xs theme-text-muted">
              Crie, pesquise, edite ou exclua vínculos entre GLPI, Bitdefender e Zabbix.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 theme-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={adminEcoSearch}
                onChange={(e) => setAdminEcoSearch(e.target.value)}
                placeholder="Filtrar ecossistema, ID ou slug..."
                className="ui-control !pl-10 w-64"
              />
            </div>

            <button
              type="button"
              onClick={() => setAdminCnjOnly((prev) => !prev)}
              className={`ui-btn ${adminCnjOnly ? "theme-accent-bg" : "ui-btn-secondary"}`}
            >
              <Filter className="w-4 h-4" />
              Serventias CNJ
            </button>

            <button type="button" onClick={onCreateClient} className="ui-btn theme-accent-bg">
              <Plus className="w-4 h-4" />
              Criar Novo Ecossistema
            </button>
          </div>
        </div>

        {filteredAdminClients.length === 0 ? (
          <div className="squircle-card p-10 text-center space-y-3">
            <EmptyAuditStudioIllustration />
            <p className="text-sm theme-text-muted">
              Nenhum ecossistema encontrado com os filtros atuais.
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5">
            {filteredAdminClients.map((c) => (
              <div
                key={c.id}
                className="squircle-card scroll-card p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold leading-snug">{c.display_name}</h3>
                    {c.is_cartorio && (
                      <span className="px-2 py-0.5 rounded-full theme-pill theme-accent-text text-[10px] font-bold uppercase shrink-0">
                        CNJ
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 text-xs font-mono theme-text-muted tabular-nums-strict">
                    <div className="flex items-center gap-2">
                      <Ticket className="w-3.5 h-3.5 theme-accent-text" />
                      <span>GLPI Entity: #{c.glpi_entity_id}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Shield className="w-3.5 h-3.5 text-emerald-500" />
                      <span className="truncate">
                        Bitdefender: {c.bitdefender_company_id || "Não vinculado"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <HardDrive className="w-3.5 h-3.5 text-sky-500" />
                      <span>Zabbix: {c.zabbix_host_slug || "Não vinculado"}</span>
                    </div>
                  </div>
                </div>

                <div
                  className="pt-3 border-t flex items-center justify-between"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <button
                    type="button"
                    onClick={() => onOpenAudit(String(c.id))}
                    className="text-xs font-bold theme-accent-text hover:underline cursor-pointer"
                  >
                    Abrir no Estúdio →
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onEditClient(c)}
                      className="ui-btn ui-btn-sm ui-btn-secondary px-2.5"
                      title="Editar ecossistema"
                      aria-label="Editar ecossistema"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteClient(c)}
                      className="ui-btn ui-btn-sm ui-btn-secondary px-2.5 hover:bg-red-500/20 text-red-500"
                      title="Excluir ecossistema"
                      aria-label="Excluir ecossistema"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="squircle-card scroll-card p-6 space-y-4">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2">
            <UserCog className="w-5 h-5 theme-accent-text" />
            Permissões de Usuários
          </h2>
          <p className="text-xs theme-text-muted">
            Usuários padrão emitem relatórios. Administradores gerenciam ecossistemas e acessos.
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
                <tr key={u.id}>
                  <td className="py-3 pr-4 font-bold">{u.name}</td>
                  <td className="py-3 pr-4 font-mono theme-text-muted">{u.email}</td>
                  <td className="py-3 pr-4">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                        u.role === "admin" ? "theme-accent-bg" : "theme-pill"
                      }`}
                    >
                      {u.role === "admin" ? "Administrador" : "Usuário Emissor"}
                    </span>
                  </td>
                  <td className="py-3 text-right">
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
    </motion.div>
  );
}