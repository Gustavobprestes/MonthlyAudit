import { ArrowRight, Building2, Database, FileImage } from "lucide-react";
import { SuperellipseTile, WhatsAppIcon } from "../../../components/SoftlanSystemIcons";
import type { DashboardTabKey, DigisacStatus } from "../../../types/audit";

interface HomeQuickModulesProps {
  isAdmin: boolean;
  clientsCount: number;
  accountsCount: number;
  templatesCount: number;
  letterheadsCount: number;
  digisacStatus: DigisacStatus | null;
  onNavigate: (target: DashboardTabKey) => void;
}

export function HomeQuickModules({
  isAdmin,
  clientsCount,
  accountsCount,
  templatesCount,
  letterheadsCount,
  digisacStatus,
  onNavigate,
}: HomeQuickModulesProps) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-mono uppercase tracking-widest theme-text-muted">
          Acesso rápido
        </h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {isAdmin && (
          <>
            <button
              type="button"
              onClick={() => onNavigate("ecosystems")}
              className="squircle-card interactive-card p-5 text-left flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <SuperellipseTile size="sm" tone="accent">
                  <Database className="w-5 h-5 theme-accent-text" />
                </SuperellipseTile>
                <span className="text-xs font-mono font-bold theme-accent-text tabular-nums-strict">
                  {clientsCount} ativos
                </span>
              </div>
              <div>
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  Clientes <ArrowRight className="w-3.5 h-3.5 theme-accent-text" />
                </h3>
                <p className="text-xs theme-text-muted mt-1 leading-relaxed">
                  Vincule GLPI, Bitdefender, Zabbix e o titular de cada cliente em um só lugar.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("accounts")}
              className="squircle-card interactive-card p-5 text-left flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <SuperellipseTile size="sm" tone="emerald">
                  <Building2 className="w-5 h-5 text-emerald-500" />
                </SuperellipseTile>
                <span className="text-xs font-mono font-bold text-emerald-500 tabular-nums-strict">
                  {accountsCount} cadastros
                </span>
              </div>
              <div>
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  Titulares <ArrowRight className="w-3.5 h-3.5 text-emerald-500" />
                </h3>
                <p className="text-xs theme-text-muted mt-1 leading-relaxed">
                  Dados do cartório, classe CNJ, e-mails, WhatsApp e busca automática no Justiça
                  Aberta.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("pdf-studio")}
              className="squircle-card interactive-card p-5 text-left flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <SuperellipseTile size="sm" tone="sky">
                  <FileImage className="w-5 h-5 text-sky-400" />
                </SuperellipseTile>
                <span className="text-xs font-mono font-bold text-sky-400 tabular-nums-strict">
                  {templatesCount} modelos • {letterheadsCount} timbrados
                </span>
              </div>
              <div>
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  Modelos de PDF <ArrowRight className="w-3.5 h-3.5 text-sky-400" />
                </h3>
                <p className="text-xs theme-text-muted mt-1 leading-relaxed">
                  Escolha o que entra no relatório, textos de WhatsApp e papéis timbrados A4.
                </p>
              </div>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => onNavigate("whatsapp")}
          className="squircle-card interactive-card p-5 text-left flex flex-col justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <SuperellipseTile size="sm" tone="emerald">
              <WhatsAppIcon size={20} className="text-emerald-500" />
            </SuperellipseTile>
            <span
              className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full ${
                digisacStatus?.configured
                  ? "bg-emerald-500/15 text-emerald-400"
                  : "bg-amber-500/15 text-amber-400"
              }`}
            >
              {digisacStatus?.configured ? "Conectado" : "Configurar"}
            </span>
          </div>
          <div>
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              WhatsApp <ArrowRight className="w-3.5 h-3.5 text-emerald-500" />
            </h3>
            <p className="text-xs theme-text-muted mt-1 leading-relaxed">
              Envie relatórios individualmente ou em lote e acompanhe o histórico de entregas.
            </p>
          </div>
        </button>
      </div>
    </section>
  );
}