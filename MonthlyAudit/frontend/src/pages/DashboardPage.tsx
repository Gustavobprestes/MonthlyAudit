import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { MonthYearPicker } from "../components/MonthYearPicker";
import { motion, AnimatePresence } from "framer-motion";
import {
  FileDown,
  Plus,
  RefreshCw,
  LogOut,
  CheckCircle2,
  HardDrive,
  FileText,
  History,
  BookmarkPlus,
  Cpu,
  ShieldCheck,
  Palette,
  X,
  UserCog,
  ChevronDown,
  Crown,
  User as UserIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  HeartPulse,
  SlidersHorizontal,
  LayoutGrid,
  Monitor,
  Server,
} from "lucide-react";
import { HeroShaderCanvas } from "../components/HeroShaderCanvas";
import { SoftlanBrand } from "../components/SoftlanBrand";
import { AnimatedSelect } from "../components/AnimatedSelect";
import { ClientMappingModal } from "../components/ClientMappingModal";
import {
  SuperellipseTile,
  IconGlpiService,
  IconBitdefenderShield,
  IconBackupVault,
  WorkstationDesktopIcon,
  RackServerIcon,
  CloudStorageNasIcon,
  ExternalBackupDriveIcon,
  EndpointAntivirusIcon,
  EmptyAuditStudioIllustration,
} from "../components/SoftlanSystemIcons";
import { THEMES, isServerAsset, normalizeSearch } from "../features/dashboard/constants";
import { HistoryTab } from "../features/dashboard/components/HistoryTab";
import { AdminTab } from "../features/dashboard/components/AdminTab";
import { apiFetch, apiDownloadPdf } from "../lib/api";
import type {
  AppTheme,
  AuditPayload,
  ClientMapping,
  HistoryRecord,
  ManagedUser,
  ReportTemplate,
  UserProfile,
} from "../types/audit";

gsap.registerPlugin(ScrollTrigger);

interface DashboardPageProps {
  user: UserProfile;
  onLogout: () => void;
}

export function DashboardPage({ user, onLogout }: DashboardPageProps) {
  const isAdmin = user.role === "admin";

  const [theme, setTheme] = useState<AppTheme>(() => {
    const saved = localStorage.getItem("softlan_theme") as AppTheme | null;
    return saved && THEMES.some((t) => t.value === saved) ? saved : "softlan";
  });
  const [themeWaveKey, setThemeWaveKey] = useState<number>(0);

  const [tab, setTab] = useState<"audit" | "history" | "admin">("audit");
  const [auditSubView, setAuditSubView] = useState<"all" | "executive" | "backups" | "assets">(
    "all"
  );
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => window.innerWidth >= 1024);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const mainContentRef = useRef<HTMLElement>(null);

  const [clients, setClients] = useState<ClientMapping[]>([]);
  const [templates, setTemplates] = useState<ReportTemplate[]>([]);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [managedUsers, setManagedUsers] = useState<ManagedUser[]>([]);

  const [selectedClientId, setSelectedClientId] = useState<string>("");
  const [referenceMonth, setReferenceMonth] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });

  const [assetSearch, setAssetSearch] = useState("");
  const [assetStatusFilter, setAssetStatusFilter] = useState<"all" | "protected" | "blocked">(
    "all"
  );

  const [auditData, setAuditData] = useState<AuditPayload | null>(null);
  const [collecting, setCollecting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientMapping | null>(null);
  const [newTplName, setNewTplName] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("softlan_theme", theme);
  }, [theme]);

  // Orquestração de animações de scroll GPU-only via GSAP ScrollTrigger
  useEffect(() => {
    if (!mainContentRef.current) return;

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.to(".gsap-scroll-progress", {
        scaleX: 1,
        ease: "none",
        scrollTrigger: {
          trigger: document.documentElement,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.25,
        },
      });

      const cards = mainContentRef.current?.querySelectorAll(".scroll-card");
      if (cards && cards.length > 0) {
        gsap.set(cards, { opacity: 0, y: 28, scale: 0.98 });
        ScrollTrigger.batch(cards, {
          start: "top 92%",
          once: true,
          onEnter: (batch) => {
            gsap.to(batch, {
              opacity: 1,
              y: 0,
              scale: 1,
              duration: 0.6,
              stagger: 0.07,
              ease: "power3.out",
              overwrite: true,
            });
          },
        });
      }

      const rows = mainContentRef.current?.querySelectorAll("tbody tr");
      if (rows && rows.length > 0) {
        gsap.set(rows, { opacity: 0, x: -12 });
        ScrollTrigger.batch(rows, {
          start: "top 95%",
          once: true,
          onEnter: (batch) => {
            gsap.to(batch, {
              opacity: 1,
              x: 0,
              duration: 0.4,
              stagger: 0.03,
              ease: "power2.out",
              overwrite: true,
            });
          },
        });
      }
    });

    return () => {
      mm.revert();
    };
  }, [tab, auditSubView, auditData, clients.length, history.length]);

  const handleThemeChange = (newTheme: AppTheme) => {
    if (newTheme === theme) return;
    setTheme(newTheme);
    setThemeWaveKey((prev) => prev + 1);
  };

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadInitialData = async () => {
    const [cList, tList, hList] = await Promise.all([
      apiFetch<ClientMapping[]>("/api/v1/clients"),
      apiFetch<ReportTemplate[]>("/api/v1/templates"),
      apiFetch<HistoryRecord[]>("/api/v1/audit/history"),
    ]);
    setClients(cList || []);
    setTemplates(tList || []);
    setHistory(hList || []);

    if (isAdmin) {
      const uList = await apiFetch<ManagedUser[]>("/api/v1/admin/users").catch(() => []);
      setManagedUsers(uList || []);
    }
  };

  useEffect(() => {
    loadInitialData().catch(console.error);
  }, [isAdmin]);

  const handleCollect = async () => {
    if (!selectedClientId) return;
    setCollecting(true);
    setTab("audit");
    setAuditSubView("all");
    setAssetSearch("");
    setAssetStatusFilter("all");
    try {
      const data = await apiFetch<AuditPayload>(
        `/api/v1/audit/collect/${selectedClientId}?month=${referenceMonth}`
      );
      setAuditData(data);
      notify("Telemetria consolidada com sucesso!");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao coletar dados.");
    } finally {
      setCollecting(false);
    }
  };

  const handleDeleteHistory = async (item: HistoryRecord) => {
    if (!isAdmin) return;
    if (
      !window.confirm(
        `Excluir definitivamente o relatório "${item.client_name}" (${item.reference_month}) do histórico?`
      )
    ) {
      return;
    }
    try {
      await apiFetch(`/api/v1/audit/history/${item.id}`, { method: "DELETE" });
      setHistory((prev) => prev.filter((h) => h.id !== item.id));
      notify("Registro removido do histórico de PDFs.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao excluir registro do histórico.");
    }
  };

  const handleDeleteEcosystem = async (client: ClientMapping) => {
    if (!window.confirm(`Deseja realmente excluir o ecossistema "${client.display_name}"?`)) {
      return;
    }
    try {
      await apiFetch(`/api/v1/clients/${client.id}`, { method: "DELETE" });
      setClients((prev) => prev.filter((c) => c.id !== client.id));
      if (String(client.id) === selectedClientId) {
        setSelectedClientId("");
        setAuditData(null);
      }
      notify("Ecossistema excluído do banco de dados.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao excluir ecossistema.");
    }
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
      notify(`Permissão de ${targetUser.name} atualizada para ${newRole.toUpperCase()}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao atualizar permissão.");
    }
  };

  const applyTemplate = (tplId: string) => {
    const tpl = templates.find((t) => String(t.id) === tplId);
    if (!tpl || !auditData) return;
    setAuditData({
      ...auditData,
      template_name: tpl.name,
      show_glpi_tickets: tpl.show_glpi_tickets,
      show_glpi_inventory: tpl.show_glpi_inventory,
      show_provimento_cnj: tpl.show_provimento_cnj,
      show_bitdefender: tpl.show_bitdefender,
      show_backups: tpl.show_backups,
      executive_summary: tpl.default_executive_summary || auditData.executive_summary,
    });
    notify(`Padrão "${tpl.name}" aplicado.`);
  };

  const handleSaveTemplate = async () => {
    if (!auditData || !newTplName.trim() || !isAdmin) return;
    try {
      const saved = await apiFetch<ReportTemplate>("/api/v1/templates", {
        method: "POST",
        body: JSON.stringify({
          name: newTplName.trim(),
          show_glpi_tickets: auditData.show_glpi_tickets,
          show_glpi_inventory: auditData.show_glpi_inventory,
          show_provimento_cnj: auditData.show_provimento_cnj,
          show_bitdefender: auditData.show_bitdefender,
          show_backups: auditData.show_backups,
          default_executive_summary: auditData.executive_summary,
        }),
      });
      setTemplates((prev) => [...prev, saved]);
      setNewTplName("");
      notify("Novo padrão de relatório salvo!");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao salvar padrão.");
    }
  };

  const handleUpdateTemplate = async (
    tpl: ReportTemplate,
    updates: { name: string; default_executive_summary: string }
  ) => {
    try {
      const updated = await apiFetch<ReportTemplate>(`/api/v1/templates/${tpl.id}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
      setTemplates((prev) => prev.map((t) => (t.id === tpl.id ? updated : t)));
      notify(`Modelo "${updated.name}" atualizado!`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao atualizar modelo.");
    }
  };

  const handleDeleteTemplate = async (tpl: ReportTemplate) => {
    if (!window.confirm(`Excluir o modelo "${tpl.name}"?`)) return;
    try {
      await apiFetch(`/api/v1/templates/${tpl.id}`, { method: "DELETE" });
      setTemplates((prev) => prev.filter((t) => t.id !== tpl.id));
      notify("Modelo excluído com sucesso.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao excluir modelo.");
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
      notify("PDF gerado e arquivado no histórico!");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao gerar PDF.");
    } finally {
      setExporting(false);
    }
  };

  const filteredUnifiedAssets = useMemo(() => {
    const base = auditData?.unified_assets ?? [];
    const term = normalizeSearch(assetSearch);
    return base.filter((asset) => {
      if (assetStatusFilter === "protected" && !asset.is_protected) return false;
      if (assetStatusFilter === "blocked" && asset.blocked_count === 0 && asset.is_protected)
        return false;
      if (!term) return true;
      const haystack = normalizeSearch(
        `${asset.endpoint_id} ${asset.hostname} ${asset.ip} ${asset.os} ${asset.cpu} ${asset.ram} ${asset.gpu} ${asset.remediation_status}`
      );
      return term.split(/\s+/).every((token) => haystack.includes(token));
    });
  }, [auditData?.unified_assets, assetSearch, assetStatusFilter]);

  const backupChannels = auditData?.backup_summary?.active_channels ?? [];
  const cnjTasks = auditData?.provimento_cnj?.tasks ?? [];
  const plantaoObitoList = auditData?.plantao_obito ?? [];

  const SidebarBody = () => (
    <div className="flex flex-col h-full justify-between p-5">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <SoftlanBrand subtitle="Monthly Audit" compact />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden h-9 w-9 flex items-center justify-center rounded-xl theme-nav-inactive cursor-pointer"
            aria-label="Fechar menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-widest theme-text-muted px-3 mb-2">
            Navegação
          </div>
          <button
            type="button"
            onClick={() => {
              setTab("audit");
              if (window.innerWidth < 1024) setSidebarOpen(false);
            }}
            className={`w-full ui-btn justify-start ${
              tab === "audit" ? "theme-accent-bg" : "theme-nav-inactive"
            }`}
          >
            <FileText className="w-4 h-4 shrink-0" />
            Estúdio de Auditoria
          </button>

          <button
            type="button"
            onClick={() => {
              setTab("history");
              if (window.innerWidth < 1024) setSidebarOpen(false);
            }}
            className={`w-full ui-btn justify-between ${
              tab === "history" ? "theme-accent-bg" : "theme-nav-inactive"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <History className="w-4 h-4 shrink-0" />
              Histórico de PDFs
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full theme-pill tabular-nums-strict">
              {history.length}
            </span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setTab("admin");
                if (window.innerWidth < 1024) setSidebarOpen(false);
              }}
              className={`w-full ui-btn justify-between ${
                tab === "admin" ? "theme-accent-bg" : "theme-nav-inactive"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Administração
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full theme-pill">
                Admin
              </span>
            </button>
          )}
        </div>

        <div
          className="pt-4 border-t space-y-2.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-widest theme-text-muted px-1">
            <Palette className="w-3.5 h-3.5 theme-accent-text" />
            Aparência &amp; Tema
          </div>
          <AnimatedSelect
            value={theme}
            searchable={false}
            onChange={(val) => handleThemeChange(val as AppTheme)}
            options={THEMES}
          />
        </div>
      </div>

      <div
        className="pt-4 border-t text-[11px] font-mono theme-text-muted space-y-1"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center justify-between">
          <span>Perfil Ativo:</span>
          <span className="font-bold theme-accent-text uppercase">
            {isAdmin ? "Administrador" : "Operador"}
          </span>
        </div>
        <div className="truncate">© 2026 Gustavo Prestes</div>
      </div>
    </div>
  );

  const sectionToggles: { key: keyof AuditPayload; label: string }[] = [
    { key: "show_glpi_tickets", label: "Chamados GLPI" },
    { key: "show_plantao_obito", label: "Plantão do Óbito" },
    { key: "show_provimento_cnj", label: "Provimento CNJ" },
    { key: "show_bitdefender", label: "Bitdefender EDR" },
    { key: "show_backups", label: "Backups (Zabbix/B2)" },
    { key: "show_glpi_inventory", label: "Inventário Unificado" },
  ];

  return (
    <div className="relative min-h-[100svh] w-full flex overflow-x-clip">
      {(collecting || exporting) && (
        <div
          className="route-progress-bar"
          role="progressbar"
          aria-label={collecting ? "Coletando telemetria" : "Gerando PDF oficial"}
        />
      )}

      <HeroShaderCanvas theme={theme} isLoading={collecting || exporting} />
      <div className="gsap-scroll-progress" aria-hidden="true" />

      <AnimatePresence>
        {themeWaveKey > 0 && (
          <motion.div
            key={themeWaveKey}
            initial={{ opacity: 0.55, scale: 0.2 }}
            animate={{ opacity: 0, scale: 2.6 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.35, ease: [0.16, 1, 0.3, 1] }}
            style={{
              background:
                "radial-gradient(circle, var(--accent-glow) 0%, transparent 70%)",
            }}
            className="fixed inset-0 z-40 pointer-events-none"
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: -24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -24, scale: 0.96 }}
            style={{
              backgroundColor: "var(--bg-surface-strong)",
              borderColor: "var(--border-strong)",
            }}
            className="fixed top-20 right-5 z-50 px-5 py-3 rounded-2xl border text-xs font-bold shadow-2xl theme-text-primary"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {sidebarOpen && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 276, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="hidden lg:block shrink-0 relative z-20 overflow-hidden"
          >
            <div className="w-[276px] p-4 h-[100svh] sticky top-0">
              <div className="squircle-card h-full">
                <SidebarBody />
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 lg:hidden bg-black/60 backdrop-blur-sm flex"
          >
            <motion.div
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              style={{
                backgroundColor: "var(--bg-surface-strong)",
                borderColor: "var(--border-subtle)",
              }}
              className="w-72 h-full border-r shadow-2xl theme-text-primary"
            >
              <SidebarBody />
            </motion.div>
            <div className="flex-1" onClick={() => setSidebarOpen(false)} />
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex-1 min-w-0 flex flex-col justify-between relative z-10 min-h-[100svh]">
        <div className="w-full">
          <header className="sticky top-0 z-30 w-full px-[var(--gutter-inline)] pt-4">
            <div className="squircle-card px-4 sm:px-5 h-16 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSidebarOpen((prev) => !prev)}
                  className="h-10 w-10 flex items-center justify-center rounded-xl theme-pill hover:opacity-85 transition cursor-pointer"
                  title={sidebarOpen ? "Recolher menu lateral" : "Expandir menu lateral"}
                  aria-label="Alternar menu lateral"
                >
                  {sidebarOpen ? (
                    <PanelLeftClose className="w-5 h-5 theme-accent-text" />
                  ) : (
                    <PanelLeftOpen className="w-5 h-5 theme-accent-text" />
                  )}
                </button>

                {!sidebarOpen && (
                  <div className="hidden sm:block">
                    <SoftlanBrand subtitle="Monthly Audit" compact />
                  </div>
                )}

                <div className="lg:hidden">
                  <SoftlanBrand subtitle="Audit" compact />
                </div>

                <nav
                  aria-label="Navegação rápida"
                  className="hidden md:flex items-center gap-1 p-1 rounded-xl theme-pill"
                >
                  {[
                    { id: "audit" as const, label: "Estúdio" },
                    { id: "history" as const, label: `Histórico (${history.length})` },
                    ...(isAdmin ? [{ id: "admin" as const, label: "Admin" }] : []),
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        tab === item.id ? "theme-accent-bg" : "theme-nav-inactive"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </nav>

                <div
                  className="hidden 2xl:flex items-center gap-2 text-xs font-mono theme-text-muted pl-3 border-l"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>
                    {tab === "audit" && "ESTÚDIO DE AUDITORIA MENSAL"}
                    {tab === "history" && "ARQUIVO IMUTÁVEL DE RELATÓRIOS"}
                    {tab === "admin" && "PAINEL DE ADMINISTRAÇÃO & GOVERNANÇA"}
                  </span>
                </div>
              </div>

              <div ref={accountMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((prev) => !prev)}
                  className="flex items-center gap-3 px-3 py-1.5 rounded-2xl theme-pill hover:opacity-90 transition cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-full theme-accent-bg flex items-center justify-center font-bold text-xs uppercase shrink-0">
                    {user.name.slice(0, 2)}
                  </div>
                  <div className="hidden sm:block text-left">
                    <div className="text-xs font-bold leading-tight theme-text-primary">
                      {user.name}
                    </div>
                    <div className="text-[10px] font-mono theme-text-muted flex items-center gap-1">
                      {isAdmin ? (
                        <>
                          <Crown className="w-3 h-3 theme-accent-text" /> Administrador
                        </>
                      ) : (
                        <>
                          <UserIcon className="w-3 h-3" /> Analista Emissor
                        </>
                      )}
                    </div>
                  </div>
                  <ChevronDown className="w-4 h-4 theme-text-muted" />
                </button>

                <AnimatePresence>
                  {accountMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 6, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.97 }}
                      style={{
                        backgroundColor: "var(--bg-surface-strong)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="absolute right-0 mt-1 w-64 rounded-2xl border shadow-2xl p-3 space-y-2 z-50 theme-text-primary"
                    >
                      <div
                        className="px-2 py-1.5 border-b"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <div className="text-xs font-bold truncate">{user.name}</div>
                        <div className="text-[11px] font-mono theme-text-muted truncate">
                          {user.sub}
                        </div>
                      </div>

                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setTab("admin");
                            setAccountMenuOpen(false);
                          }}
                          className="ui-btn ui-btn-sm ui-btn-menu theme-nav-inactive"
                        >
                          <UserCog className="w-4 h-4 theme-accent-text shrink-0" />
                          Gerenciar Ecossistemas &amp; Usuários
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={onLogout}
                        className="ui-btn ui-btn-sm ui-btn-menu text-red-500 hover:bg-red-500/15"
                      >
                        <LogOut className="w-4 h-4 shrink-0" />
                        Encerrar Sessão
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </header>

          <main ref={mainContentRef} className="w-full px-[var(--gutter-inline)] py-6">
            <AnimatePresence mode="wait">
              {tab === "audit" && (
                <motion.div
                  key="tab-audit"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.25 }}
                  className="space-y-5 w-full"
                >
                  {/* Barra de Seleção de Cliente e Competência */}
                  <section className="squircle-card p-5 grid md:grid-cols-12 gap-4 items-end relative z-20">
                    <div className="md:col-span-5">
                      <label className="block text-[11px] font-mono uppercase tracking-wider theme-text-muted mb-2">
                        Cliente / Serventia Mapeada
                      </label>
                      <AnimatedSelect
                        value={selectedClientId}
                        onChange={setSelectedClientId}
                        placeholder="Selecione o cliente para auditar..."
                        options={clients.map((c) => ({
                          value: String(c.id),
                          label: c.display_name,
                          sublabel: `GLPI #${c.glpi_entity_id}${
                            c.zabbix_host_slug ? ` • Zabbix: ${c.zabbix_host_slug}` : ""
                          }`,
                        }))}
                      />
                    </div>

                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-mono uppercase tracking-wider theme-text-muted mb-2">
                        Competência (Mês/Ano)
                      </label>
                      <MonthYearPicker value={referenceMonth} onChange={setReferenceMonth} />
                    </div>

                    <div className="md:col-span-4 flex gap-3">
                      <button
                        type="button"
                        disabled={!selectedClientId || collecting}
                        onClick={handleCollect}
                        className="flex-1 ui-btn theme-accent-bg"
                      >
                        <RefreshCw className={`w-4 h-4 ${collecting ? "animate-spin" : ""}`} />
                        {collecting ? "Coletando APIs..." : "Coletar Dados"}
                      </button>
                    </div>
                  </section>

                  {/* Skeleton Estrutural Animado durante a Coleta */}
                  {collecting ? (
                    <div className="space-y-5" aria-busy="true" aria-label="Consolidando telemetria">
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                        {[1, 2, 3, 4].map((i) => (
                          <div key={i} className="squircle-card p-5 space-y-4">
                            <div className="flex justify-between items-center">
                              <div className="h-3.5 w-28 ui-skeleton" />
                              <div className="h-9 w-9 ui-skeleton rounded-xl" />
                            </div>
                            <div className="h-8 w-36 ui-skeleton" />
                            <div className="h-3 w-44 ui-skeleton" />
                          </div>
                        ))}
                      </div>
                      <div className="squircle-card p-6 space-y-4">
                        <div className="h-4 w-56 ui-skeleton" />
                        <div className="h-28 w-full ui-skeleton" />
                      </div>
                    </div>
                  ) : clients.length === 0 ? (
                    <div className="squircle-card p-10 text-center space-y-4">
                      <EmptyAuditStudioIllustration />
                      <p className="text-sm theme-text-muted">
                        Nenhum cliente ou ecossistema foi vinculado ainda.
                      </p>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setTab("admin")}
                          className="ui-btn theme-accent-bg"
                        >
                          <Plus className="w-4 h-4" />
                          Ir para Administração e Vincular Cliente
                        </button>
                      )}
                    </div>
                  ) : (
                    !auditData && (
                      <div className="squircle-card p-10 text-center space-y-3">
                        <EmptyAuditStudioIllustration />
                        <h3 className="text-sm font-bold">Pronto para Consolidar Telemetria</h3>
                        <p className="text-xs theme-text-muted max-w-md mx-auto">
                          Selecione um cliente mapeado e a competência desejada acima para extrair
                          chamados GLPI, Plantão do Óbito, licenciamento Bitdefender e SLA de
                          backups Backblaze/Zabbix.
                        </p>
                      </div>
                    )
                  )}

                  {!collecting && auditData && (
                    <motion.div
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="space-y-5"
                    >
                      {/* Barra Horizontal Compacta: Seções do PDF + Template + Exportação */}
                      <section className="squircle-card scroll-card p-4 sm:p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div className="flex items-center gap-2.5">
                            <SlidersHorizontal className="w-4 h-4 theme-accent-text shrink-0" />
                            <div>
                              <h2 className="text-xs font-bold uppercase tracking-wider">
                                Composição do Relatório PDF ({auditData.client_name})
                              </h2>
                              <p className="text-[11px] theme-text-muted">
                                Ative ou oculte blocos do PDF e baixe o documento oficial assinado.
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <div className="w-56">
                              <AnimatedSelect
                                value=""
                                onChange={applyTemplate}
                                searchable={false}
                                placeholder="Aplicar padrão salvo..."
                                options={templates.map((t) => ({
                                  value: String(t.id),
                                  label: t.name,
                                }))}
                              />
                            </div>

                            {isAdmin && (
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={newTplName}
                                  onChange={(e) => setNewTplName(e.target.value)}
                                  placeholder="Novo padrão..."
                                  className="ui-control w-40"
                                />
                                <button
                                  type="button"
                                  onClick={handleSaveTemplate}
                                  className="ui-btn ui-btn-secondary px-3"
                                  title="Salvar padrão"
                                  aria-label="Salvar padrão de relatório"
                                >
                                  <BookmarkPlus className="w-4 h-4 theme-accent-text" />
                                </button>
                              </div>
                            )}

                            <button
                              type="button"
                              disabled={exporting}
                              onClick={handleExportPdf}
                              className="ui-btn theme-accent-bg shadow-lg"
                            >
                              <FileDown className="w-4 h-4" />
                              {exporting ? "Gerando PDF..." : "Gerar e Baixar PDF Oficial"}
                            </button>
                          </div>
                        </div>

                        {/* Pílulas Interativas de Seções do PDF */}
                        <div
                          className="flex flex-wrap items-center gap-2 pt-3 border-t"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          {sectionToggles.map((toggle) => {
                            const active = Boolean(auditData[toggle.key]);
                            return (
                              <button
                                key={toggle.key}
                                type="button"
                                onClick={() =>
                                  setAuditData({ ...auditData, [toggle.key]: !active })
                                }
                                className={`ui-btn ui-btn-sm ${
                                  active
                                    ? "theme-accent-bg"
                                    : "ui-btn-secondary opacity-75 hover:opacity-100"
                                }`}
                              >
                                <span
                                  className={`w-2 h-2 rounded-full ${
                                    active ? "bg-white" : "bg-current opacity-40"
                                  }`}
                                />
                                {toggle.label}
                              </button>
                            );
                          })}
                        </div>
                      </section>

                      {/* KPIs Executivos em 4 Colunas Balanceadas (Full-Width) */}
                      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                        <div className="squircle-card scroll-card p-5 flex flex-col justify-between">
                          <div className="flex items-center justify-between text-xs theme-text-muted mb-2">
                            <span className="font-mono uppercase">Chamados GLPI</span>
                            <SuperellipseTile size="sm" tone="accent">
                              <IconGlpiService className="w-5 h-5" />
                            </SuperellipseTile>
                          </div>
                          <div className="text-3xl font-black tabular-nums-strict">
                            {auditData.glpi_summary?.total_resolved ?? 0}
                            <span className="text-sm font-normal theme-text-muted">
                              {" "}
                              / {auditData.glpi_summary?.total_opened ?? 0} concluídos
                            </span>
                          </div>
                        </div>

                        <div className="squircle-card scroll-card p-5 flex flex-col justify-between">
                          <div className="flex items-center justify-between text-xs theme-text-muted mb-2">
                            <span className="font-mono uppercase">Bitdefender Licenças</span>
                            <SuperellipseTile size="sm" tone="emerald">
                              <IconBitdefenderShield className="w-5 h-5" />
                            </SuperellipseTile>
                          </div>
                          <div>
                            <div className="text-3xl font-black text-emerald-500 tabular-nums-strict">
                              {auditData.bitdefender_summary
                                ? `${
                                    auditData.bitdefender_summary.used_seats ??
                                    auditData.bitdefender_summary.managed_endpoints
                                  } / ${
                                    auditData.bitdefender_summary.total_seats ??
                                    auditData.bitdefender_summary.total_endpoints
                                  }`
                                : "N/A"}
                            </div>
                            <div className="text-[11px] theme-text-muted mt-1 tabular-nums-strict">
                              {auditData.bitdefender_summary
                                ? `Validade: ${
                                    auditData.bitdefender_summary.expiration_date || "Não informada"
                                  } • Bloqueios: ${
                                    auditData.bitdefender_summary.total_blocked_events ?? 0
                                  }`
                                : "Empresa não vinculada"}
                            </div>
                          </div>
                        </div>

                        <div className="squircle-card scroll-card p-5 flex flex-col justify-between">
                          <div className="flex items-center justify-between text-xs theme-text-muted mb-2">
                            <span className="font-mono uppercase">SLA Backups (30d)</span>
                            <SuperellipseTile size="sm" tone="sky">
                              <IconBackupVault className="w-5 h-5" />
                            </SuperellipseTile>
                          </div>
                          <div>
                            <div className="text-3xl font-black tabular-nums-strict">
                              {auditData.backup_summary && backupChannels.length > 0
                                ? `${auditData.backup_summary.overall_sla_percent ?? 100}%`
                                : "N/A"}
                            </div>
                            <div className="text-[11px] theme-text-muted mt-1 tabular-nums-strict">
                              {auditData.backup_summary
                                ? `${backupChannels.length} camadas auditadas`
                                : "Host Zabbix não vinculado"}
                            </div>
                          </div>
                        </div>

                        <div className="squircle-card scroll-card p-5 flex flex-col justify-between">
                          <div className="flex items-center justify-between text-xs theme-text-muted mb-2">
                            <span className="font-mono uppercase">Ativos Consolidados</span>
                            <SuperellipseTile size="sm" tone="accent">
                              <Cpu className="w-5 h-5 theme-accent-text" />
                            </SuperellipseTile>
                          </div>
                          <div>
                            <div className="text-3xl font-black tabular-nums-strict">
                              {auditData.unified_assets?.length ?? 0}
                            </div>
                            <div className="text-[11px] theme-text-muted mt-1">
                              Inventário GLPI + Endpoints EDR
                            </div>
                          </div>
                        </div>
                      </section>

                      {/* Abas Rápidas de Foco */}
                      <div className="flex flex-wrap items-center gap-2">
                        {[
                          { id: "all", label: "Visão Completa (Bento Grid)", icon: LayoutGrid },
                          { id: "executive", label: "Parecer, CNJ & Óbito", icon: FileText },
                          { id: "backups", label: "Backups & Continuidade", icon: HardDrive },
                          {
                            id: "assets",
                            label: `Inventário & Bitdefender (${auditData.unified_assets?.length ?? 0})`,
                            icon: Monitor,
                          },
                        ].map((sub) => {
                          const IconComp = sub.icon;
                          const active = auditSubView === sub.id;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() =>
                                setAuditSubView(
                                  sub.id as "all" | "executive" | "backups" | "assets"
                                )
                              }
                              className={`ui-btn ui-btn-sm ${
                                active ? "theme-accent-bg" : "ui-btn-secondary"
                              }`}
                            >
                              <IconComp className="w-3.5 h-3.5" />
                              {sub.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Bento Row 2: Parecer Executivo + Provimento CNJ / Plantão Óbito */}
                      {(auditSubView === "all" || auditSubView === "executive") && (
                        <div className="grid xl:grid-cols-12 gap-5 items-stretch">
                          <div
                            className={`squircle-card scroll-card p-6 flex flex-col h-full gap-3 ${
                              (auditData.show_provimento_cnj &&
                                auditData.provimento_cnj?.has_project) ||
                              (auditData.show_plantao_obito && plantaoObitoList.length > 0)
                                ? "xl:col-span-7"
                                : "xl:col-span-12"
                            }`}
                          >
                            <label className="block text-xs font-mono uppercase tracking-wider theme-accent-text">
                              Parecer Executivo da Engenharia (Editável)
                            </label>
                            <textarea
                              rows={6}
                              value={auditData.executive_summary || ""}
                              onChange={(e) =>
                                setAuditData({ ...auditData, executive_summary: e.target.value })
                              }
                              className="w-full flex-1 min-h-[180px] theme-input !h-auto rounded-xl p-4 text-sm leading-relaxed resize-y"
                            />
                          </div>

                          {((auditData.show_provimento_cnj &&
                            auditData.provimento_cnj?.has_project) ||
                            (auditData.show_plantao_obito && plantaoObitoList.length > 0)) && (
                            <div className="xl:col-span-5 space-y-5">
                              {auditData.show_provimento_cnj &&
                                auditData.provimento_cnj?.has_project && (
                                  <div className="squircle-card scroll-card p-6 space-y-4">
                                    <div className="flex items-center justify-between gap-3">
                                      <div>
                                        <span className="text-[11px] font-mono theme-accent-text uppercase tabular-nums-strict">
                                          Adequação Normativa • Ticket #
                                          {auditData.provimento_cnj.ticket_id}
                                        </span>
                                        <h3 className="text-sm font-bold">
                                          {auditData.provimento_cnj.project_title}
                                        </h3>
                                      </div>
                                      <span className="text-2xl font-black theme-accent-text shrink-0 tabular-nums-strict">
                                        {auditData.provimento_cnj.progress_percent}%
                                      </span>
                                    </div>
                                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                                      {cnjTasks.map((task) => (
                                        <div
                                          key={task.id}
                                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl theme-pill text-xs"
                                        >
                                          <span className="leading-snug">{task.title}</span>
                                          <span
                                            className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                                              task.completed ? "text-emerald-500" : "text-amber-500"
                                            }`}
                                          >
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                            {task.completed ? "Concluída" : "Em Execução"}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                              {auditData.show_plantao_obito && plantaoObitoList.length > 0 && (
                                <div className="squircle-card scroll-card p-6 space-y-4">
                                  <div className="flex items-center gap-2">
                                    <HeartPulse className="w-4 h-4 theme-accent-text" />
                                    <h3 className="text-xs font-bold uppercase tracking-wider tabular-nums-strict">
                                      Plantão do Óbito ({plantaoObitoList.length})
                                    </h3>
                                  </div>

                                  <div className="space-y-3">
                                    {plantaoObitoList.map((po) => (
                                      <div
                                        key={po.ticket_id}
                                        className="p-3.5 rounded-2xl theme-pill space-y-1.5"
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="text-xs font-bold">
                                            #{po.ticket_id} — {po.title}
                                          </span>
                                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-500 text-[10px] font-bold uppercase">
                                            {po.status}
                                          </span>
                                        </div>
                                        <div className="text-[11px] font-mono theme-text-muted tabular-nums-strict">
                                          {po.opened_at} → {po.closed_at} • {po.technician}
                                        </div>
                                        <div className="text-xs leading-relaxed opacity-90">
                                          {po.validation_text}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Bento Row 3: Telemetria de Backups & Continuidade (Full-Width) */}
                      {(auditSubView === "all" || auditSubView === "backups") &&
                        auditData.show_backups &&
                        auditData.backup_summary &&
                        backupChannels.length > 0 && (
                          <section className="squircle-card scroll-card p-6 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <HardDrive className="w-4 h-4 theme-accent-text" />
                                <h3 className="text-sm font-bold uppercase tracking-wider">
                                  Telemetria de Backups &amp; Continuidade (
                                  {auditData.backup_summary.host_slug})
                                </h3>
                              </div>
                              <span className="text-xs font-mono theme-accent-text font-bold tabular-nums-strict">
                                SLA Competência: {auditData.backup_summary.overall_sla_percent}%
                              </span>
                            </div>

                            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
                              {backupChannels.map((ch) => (
                                <div
                                  key={ch.channel}
                                  className={`p-3.5 rounded-xl border ${
                                    ch.is_healthy
                                      ? "bg-emerald-500/15 border-emerald-500/35"
                                      : "bg-red-500/15 border-red-500/35"
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold truncate">{ch.channel}</span>
                                    <span
                                      className={`text-[11px] font-extrabold uppercase ${
                                        ch.is_healthy ? "text-emerald-500" : "text-red-500"
                                      }`}
                                    >
                                      {ch.status}
                                    </span>
                                  </div>
                                  <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono theme-text-muted tabular-nums-strict">
                                    <span>SLA: {ch.sla_30d_percent}%</span>
                                    <span>{ch.last_check}</span>
                                  </div>
                                  {ch.timeline && ch.timeline.length > 0 && (
                                    <div className="mt-2.5 flex items-center gap-1">
                                      {ch.timeline.map((t) => (
                                        <span
                                          key={t.date}
                                          title={`${t.date}: ${t.ok ? "Funcional" : "Com Falha"}`}
                                          className={`h-2 flex-1 rounded-sm ${
                                            t.ok ? "bg-emerald-500" : "bg-red-500"
                                          }`}
                                        />
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>

                            {(auditData.backup_summary.disk_usage?.length ?? 0) > 0 && (
                              <div
                                className="pt-3 border-t space-y-2"
                                style={{ borderColor: "var(--border-subtle)" }}
                              >
                                <div className="text-[11px] font-mono uppercase tracking-wider theme-text-muted">
                                  Ocupação de Disco &amp; Armazenamento Monitorado (%)
                                </div>
                                <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                                  {auditData.backup_summary.disk_usage.map((d) => {
                                    const isCloudOrNas =
                                      d.volume.toLowerCase().includes("replica") ||
                                      d.volume.toLowerCase().includes("nuvem") ||
                                      d.volume.toLowerCase().includes("storage") ||
                                      d.volume.toLowerCase().includes("b2");
                                    return (
                                      <div
                                        key={d.volume}
                                        className="p-2.5 rounded-xl theme-pill space-y-1.5"
                                      >
                                        <div className="flex items-center justify-between text-xs font-semibold gap-2">
                                          <span className="flex items-center gap-2 truncate">
                                            {isCloudOrNas ? (
                                              <CloudStorageNasIcon className="w-4 h-4 theme-accent-text shrink-0" />
                                            ) : (
                                              <ExternalBackupDriveIcon className="w-4 h-4 theme-accent-text shrink-0" />
                                            )}
                                            <span className="truncate">{d.volume}</span>
                                          </span>
                                          <span className="font-mono shrink-0 tabular-nums-strict">
                                            {d.used_percent}%
                                          </span>
                                        </div>
                                        <div className="w-full h-1.5 rounded-full bg-current/10 overflow-hidden">
                                          <div
                                            style={{ width: `${Math.min(d.used_percent, 100)}%` }}
                                            className={`h-full rounded-full ${
                                              d.used_percent >= 90
                                                ? "bg-red-500"
                                                : d.used_percent >= 80
                                                  ? "bg-amber-500"
                                                  : "bg-emerald-500"
                                            }`}
                                          />
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </section>
                        )}

                      {/* Bento Row 4: Inventário Unificado & Telemetria Bitdefender (Full-Width) */}
                      {(auditSubView === "all" || auditSubView === "assets") &&
                        (auditData.show_glpi_inventory || auditData.show_bitdefender) &&
                        (auditData.unified_assets?.length ?? 0) > 0 && (
                          <section className="squircle-card scroll-card p-5 sm:p-6 space-y-5">
                            <div className="flex flex-wrap items-center justify-between gap-4">
                              <div className="flex items-center gap-2.5">
                                <Cpu className="w-5 h-5 theme-accent-text shrink-0" />
                                <div>
                                  <h3 className="text-sm font-bold uppercase tracking-wider tabular-nums-strict">
                                    Inventário Unificado &amp; Telemetria Bitdefender (
                                    {filteredUnifiedAssets.length} /{" "}
                                    {auditData.unified_assets.length} ativos)
                                  </h3>
                                  <p className="text-[11px] theme-text-muted">
                                    Consolidação cruzada de hardware GLPI e proteção ativa de
                                    endpoints GravityZone.
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                                <div className="relative flex-1 sm:flex-initial">
                                  <Search className="w-4 h-4 theme-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  <input
                                    type="text"
                                    value={assetSearch}
                                    onChange={(e) => setAssetSearch(e.target.value)}
                                    placeholder="Buscar hostname, IP, ID, CPU, SO..."
                                    className="ui-control !pl-10 w-full sm:w-72"
                                  />
                                </div>

                                <div className="flex items-center gap-1 p-1 rounded-xl theme-pill">
                                  {[
                                    { id: "all", label: "Todos" },
                                    { id: "protected", label: "Protegidos" },
                                    { id: "blocked", label: "Com Bloqueios" },
                                  ].map((f) => (
                                    <button
                                      key={f.id}
                                      type="button"
                                      onClick={() =>
                                        setAssetStatusFilter(f.id as "all" | "protected" | "blocked")
                                      }
                                      className={`ui-btn ui-btn-sm ${
                                        assetStatusFilter === f.id
                                          ? "theme-accent-bg"
                                          : "theme-text-muted hover:opacity-85"
                                      }`}
                                    >
                                      {f.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>

                            {/* Visualização Mobile/Tablet (< 768px) */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:hidden">
                              {filteredUnifiedAssets.map((asset) => {
                                const serverType = isServerAsset(asset.hostname, asset.os);
                                return (
                                  <div
                                    key={`card-${asset.hostname}-${asset.endpoint_id}`}
                                    className="p-4 rounded-2xl theme-pill space-y-2.5"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="flex items-center gap-2">
                                        {serverType ? (
                                          <Server className="w-4 h-4 theme-accent-text shrink-0" />
                                        ) : (
                                          <Monitor className="w-4 h-4 theme-accent-text shrink-0" />
                                        )}
                                        <div>
                                          <div className="text-xs font-bold">{asset.hostname}</div>
                                          <div className="text-[10px] font-mono theme-text-muted tabular-nums-strict">
                                            IP: {asset.ip} • ID: {asset.endpoint_id.slice(0, 10)}
                                          </div>
                                        </div>
                                      </div>
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                          asset.is_protected
                                            ? "bg-emerald-500/20 text-emerald-500"
                                            : "bg-amber-500/20 text-amber-500"
                                        }`}
                                      >
                                        {asset.remediation_status}
                                      </span>
                                    </div>

                                    <div
                                      className="text-[11px] theme-text-muted space-y-1 pt-1.5 border-t"
                                      style={{ borderColor: "var(--border-subtle)" }}
                                    >
                                      <div>
                                        <strong>CPU:</strong> {asset.cpu}
                                      </div>
                                      <div className="flex items-center justify-between tabular-nums-strict">
                                        <span>
                                          <strong>RAM:</strong>{" "}
                                          <span className="theme-accent-text font-mono font-bold">
                                            {asset.ram}
                                          </span>
                                        </span>
                                        <span>
                                          <strong>Bloqueios:</strong> {asset.blocked_count}
                                        </span>
                                      </div>
                                      <div>
                                        <strong>SO:</strong> {asset.os}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Visualização Desktop (>= 768px) */}
                            <div className="hidden md:block overflow-x-auto">
                              <table className="w-full text-left text-xs">
                                <thead
                                  className="border-b theme-text-muted font-mono text-[10px] uppercase"
                                  style={{ borderColor: "var(--border-subtle)" }}
                                >
                                  <tr>
                                    <th className="py-3 pr-4">Estação / Hostname</th>
                                    <th className="py-3 pr-4">Endereço IP</th>
                                    <th className="py-3 pr-4">Processador (CPU)</th>
                                    <th className="py-3 pr-4">Memória</th>
                                    <th className="py-3 pr-4">Placa de Vídeo</th>
                                    <th className="py-3 pr-4">Sistema Operacional</th>
                                    <th className="py-3 pr-4 text-center">Bloqueios</th>
                                    <th className="py-3">Mitigação / Proteção</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-current/10">
                                  {filteredUnifiedAssets.map((asset) => {
                                    const serverType = isServerAsset(asset.hostname, asset.os);
                                    return (
                                      <tr
                                        key={`${asset.hostname}-${asset.endpoint_id}`}
                                        className="hover:bg-[var(--bg-hover)] transition-colors"
                                      >
                                        <td className="py-3 pr-4 whitespace-nowrap">
                                          <div className="flex items-center gap-2.5">
                                            {serverType ? (
                                              <RackServerIcon className="w-4 h-4 theme-accent-text shrink-0" />
                                            ) : (
                                              <WorkstationDesktopIcon className="w-4 h-4 theme-accent-text shrink-0" />
                                            )}
                                            <div>
                                              <div className="font-bold">{asset.hostname}</div>
                                              <div className="text-[10px] font-mono theme-text-muted tabular-nums-strict">
                                                ID EDR: {asset.endpoint_id.slice(0, 10)}
                                              </div>
                                            </div>
                                          </div>
                                        </td>
                                        <td className="py-3 pr-4 font-mono text-xs whitespace-nowrap tabular-nums-strict">
                                          {asset.ip}
                                        </td>
                                        <td className="py-3 pr-4 theme-text-muted max-w-[260px]">
                                          {asset.cpu !== "-" ? (
                                            asset.cpu
                                          ) : (
                                            <span className="italic opacity-70">
                                              Aguardando ficha GLPI
                                            </span>
                                          )}
                                        </td>
                                        <td className="py-3 pr-4 whitespace-nowrap tabular-nums-strict">
                                          {asset.ram !== "-" ? (
                                            <span className="px-2 py-0.5 rounded-md theme-pill theme-accent-text font-mono font-bold text-[11px]">
                                              {asset.ram}
                                            </span>
                                          ) : (
                                            <span className="theme-text-muted">-</span>
                                          )}
                                        </td>
                                        <td className="py-3 pr-4 theme-text-muted max-w-[200px]">
                                          {asset.gpu !== "-" ? asset.gpu : "-"}
                                        </td>
                                        <td className="py-3 pr-4 theme-text-muted whitespace-nowrap">
                                          {asset.os}
                                        </td>
                                        <td className="py-3 pr-4 text-center font-mono font-bold tabular-nums-strict">
                                          {asset.blocked_count}
                                        </td>
                                        <td className="py-3 whitespace-nowrap">
                                          <span
                                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                              asset.is_protected
                                                ? "bg-emerald-500/15 text-emerald-500"
                                                : "bg-amber-500/15 text-amber-500"
                                            }`}
                                          >
                                            <EndpointAntivirusIcon className="w-3.5 h-3.5 shrink-0" />
                                            <span>{asset.remediation_status}</span>
                                          </span>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </section>
                        )}
                    </motion.div>
                  )}
                </motion.div>
              )}

              {tab === "history" && (
                <HistoryTab
                  history={history}
                  isAdmin={isAdmin}
                  defaultMonth={referenceMonth}
                  onDeleteHistory={handleDeleteHistory}
                />
              )}

              {tab === "admin" && isAdmin && (
                <AdminTab
                  clients={clients}
                  templates={templates}
                  managedUsers={managedUsers}
                  onOpenAudit={(clientId) => {
                    setSelectedClientId(clientId);
                    setTab("audit");
                  }}
                  onCreateClient={() => {
                    setEditingClient(null);
                    setModalOpen(true);
                  }}
                  onEditClient={(client) => {
                    setEditingClient(client);
                    setModalOpen(true);
                  }}
                  onDeleteClient={handleDeleteEcosystem}
                  onUpdateTemplate={handleUpdateTemplate}
                  onDeleteTemplate={handleDeleteTemplate}
                  onRoleToggle={handleRoleToggle}
                />
              )}
            </AnimatePresence>
          </main>
        </div>

        <footer className="w-full px-[var(--gutter-inline)] pb-5 pt-2">
          <div className="squircle-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono theme-text-muted">
            <span>© 2026 Gustavo Prestes • Todos os direitos reservados.</span>
            <span>Monthly Audit Platform • Engenharia &amp; Governança</span>
          </div>
        </footer>
      </div>

      {isAdmin && (
        <ClientMappingModal
          open={modalOpen}
          editingClient={editingClient}
          onClose={() => {
            setModalOpen(false);
            setEditingClient(null);
          }}
          onSaved={(savedClient) => {
            setClients((prev) => {
              const exists = prev.some((c) => c.id === savedClient.id);
              return exists
                ? prev.map((c) => (c.id === savedClient.id ? savedClient : c))
                : [...prev, savedClient];
            });
            setSelectedClientId(String(savedClient.id));
            notify(
              editingClient
                ? "Ecossistema atualizado no PostgreSQL!"
                : "Novo ecossistema criado e salvo!"
            );
          }}
        />
      )}
    </div>
  );
}