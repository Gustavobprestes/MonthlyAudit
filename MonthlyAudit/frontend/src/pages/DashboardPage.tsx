import { useEffect, useMemo, useRef, useState } from "react";
import { HomeTab } from "../features/dashboard/components/HomeTab";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SchedulesTab } from "../features/dashboard/components/SchedulesTab";
import { MonthYearPicker } from "../components/MonthYearPicker";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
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
  UserCog,
  Crown,
  User as UserIcon,
  Search,
  HeartPulse,
  SlidersHorizontal,
  LayoutGrid,
  Monitor,
  Server,
  Mail,
  Home,
  Check,
  Trash2,
  X,
} from "lucide-react";
import { HeroShaderCanvas } from "../components/HeroShaderCanvas";
import { SoftlanBrand } from "../components/SoftlanBrand";
import { AnimatedSelect } from "../components/AnimatedSelect";
import { ClientMappingModal } from "../components/ClientMappingModal";
import { ToastStack, type ToastItem, type ToastTone } from "../components/ToastStack";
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
import {
  inputPopoverVariants,
  modalBackdropVariants,
  modalPanelVariants,
  pageTransitionVariants,
  SOFTLAN_SPRING,
} from "../lib/motion";
import type {
  AppTheme,
  AuditPayload,
  ClientMapping,
  HistoryRecord,
  ManagedUser,
  PdfLetterhead,
  ReportTemplate,
  UserProfile,
} from "../types/audit";

gsap.registerPlugin(ScrollTrigger);

interface DashboardPageProps {
  user: UserProfile;
  onLogout: () => void;
}

type GlassyNavKey = "home" | "audit" | "schedules" | "admin" | "account";

type ExtendedReportTemplate = ReportTemplate & {
  show_plantao_obito?: boolean;
  letterhead_id?: number | null;
};

interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => Promise<void>;
}

function formatTaskDayMonth(rawDate?: string): string {
  if (!rawDate) return "";
  const clean = rawDate.trim();
  const isoMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}`;
  }
  const brMatch = clean.match(/^(\d{2})\/(\d{2})(?:\/\d{4})?/);
  if (brMatch) {
    return `${brMatch[1]}/${brMatch[2]}`;
  }
  return "";
}

export function DashboardPage({ user, onLogout }: DashboardPageProps) {
  const isAdmin = user.role === "admin";

  const [theme, setTheme] = useState<AppTheme>(() => {
    const saved = localStorage.getItem("softlan_theme") as AppTheme | null;
    return saved && THEMES.some((t) => t.value === saved) ? saved : "softlan";
  });

  const [tab, setTab] = useState<"home" | "audit" | "schedules" | "history" | "admin">("home");
  const [activeHeaderNav, setActiveHeaderNav] = useState<GlassyNavKey>("home");
  const [auditSubView, setAuditSubView] = useState<"all" | "executive" | "backups" | "assets">(
    "all"
  );

  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const themeMenuRef = useRef<HTMLDivElement>(null);
  const mainContentRef = useRef<HTMLElement>(null);

  const [clients, setClients] = useState<ClientMapping[]>([]);
  const [templates, setTemplates] = useState<ExtendedReportTemplate[]>([]);
  const [letterheads, setLetterheads] = useState<PdfLetterhead[]>([]);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [managedUsers, setManagedUsers] = useState<ManagedUser[]>([]);

  const [selectedClientId, setSelectedClientId] = useState<string>("");
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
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
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const auditSessionKey = auditData
    ? `${auditData.client_mapping_id}-${auditData.reference_month}`
    : "";

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("softlan_theme", theme);
  }, [theme]);

  useEffect(() => {
    if (!confirmDialog) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !confirmBusy) setConfirmDialog(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [confirmDialog, confirmBusy]);

  // Orquestração de animações de scroll GPU-only via GSAP ScrollTrigger (sem re-disparar ao digitar no parecer)
  useEffect(() => {
    if (!mainContentRef.current) return;

    let mm: gsap.MatchMedia | null = null;
    const rafId = window.requestAnimationFrame(() => {
      if (!mainContentRef.current) return;

      mm = gsap.matchMedia();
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
          gsap.set(cards, { opacity: 0, y: 20, force3D: true });
          ScrollTrigger.batch(cards, {
            start: "top 92%",
            once: true,
            onEnter: (batch) => {
              gsap.to(batch, {
                opacity: 1,
                y: 0,
                duration: 0.5,
                stagger: 0.05,
                ease: "power3.out",
                force3D: true,
                overwrite: true,
              });
            },
          });
        }

        const rows = mainContentRef.current?.querySelectorAll("tbody tr");
        if (rows && rows.length > 0) {
          gsap.set(rows, { opacity: 0, x: -10, force3D: true });
          ScrollTrigger.batch(rows, {
            start: "top 95%",
            once: true,
            onEnter: (batch) => {
              gsap.to(batch, {
                opacity: 1,
                x: 0,
                duration: 0.35,
                stagger: 0.025,
                ease: "power2.out",
                force3D: true,
                overwrite: true,
              });
            },
          });
        }

        ScrollTrigger.refresh();
      });
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      mm?.revert();
    };
  }, [tab, auditSubView, auditSessionKey, clients.length, history.length, letterheads.length]);

  const handleThemeChange = (newTheme: AppTheme) => {
    if (newTheme === theme) return;
    setTheme(newTheme);
    setThemeMenuOpen(false);
  };

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const notify = (message: string, tone: ToastTone = "info") => {
    const autoTone: ToastTone =
      tone !== "info"
        ? tone
        : /erro|falha|não foi possível|inválid/i.test(message)
          ? "error"
          : /sucesso|salvo|enviado|conectad|atualizad|ativad|consolidada|criado|agendado/i.test(
                message
              )
            ? "success"
            : /atenção|desconectad|pausado|removido|excluíd/i.test(message)
              ? "warning"
              : "info";

    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone: autoTone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gmailParam = params.get("gmail");
    if (gmailParam === "connected") {
      setTab("schedules");
      setActiveHeaderNav("schedules");
      notify("Conta Gmail conectada com sucesso para envios agendados!", "success");
      window.history.replaceState({}, "", window.location.pathname);
    } else if (gmailParam === "error") {
      setTab("schedules");
      setActiveHeaderNav("schedules");
      notify("Não foi possível conectar a conta Gmail. Verifique as credenciais OAuth.", "error");
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  const loadInitialData = async () => {
    const [cList, tList, hList, lhList] = await Promise.all([
      apiFetch<ClientMapping[]>("/api/v1/clients"),
      apiFetch<ExtendedReportTemplate[]>("/api/v1/templates"),
      apiFetch<HistoryRecord[]>("/api/v1/audit/history"),
      apiFetch<PdfLetterhead[]>("/api/v1/letterheads").catch(() => []),
    ]);
    setClients(cList || []);
    setTemplates(tList || []);
    setHistory(hList || []);
    setLetterheads(lhList || []);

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
    setActiveHeaderNav("audit");
    setAuditSubView("all");
    setSelectedTemplateId("");
    setAssetSearch("");
    setAssetStatusFilter("all");
    try {
      const data = await apiFetch<AuditPayload>(
        `/api/v1/audit/collect/${selectedClientId}?month=${referenceMonth}`
      );
      setAuditData(data);
      notify("Telemetria consolidada com sucesso!", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao coletar dados.", "error");
    } finally {
      setCollecting(false);
    }
  };

  const handleDeleteHistory = (item: HistoryRecord) => {
    if (!isAdmin) return;
    setConfirmDialog({
      title: "Excluir Relatório do Histórico",
      message: `Excluir definitivamente o relatório "${item.client_name}" (${item.reference_month}) do histórico?`,
      confirmLabel: "Excluir Relatório",
      onConfirm: async () => {
        try {
          await apiFetch(`/api/v1/audit/history/${item.id}`, { method: "DELETE" });
          setHistory((prev) => prev.filter((h) => h.id !== item.id));
          notify("Registro removido do histórico de PDFs.", "warning");
        } catch (err) {
          notify(
            err instanceof Error ? err.message : "Erro ao excluir registro do histórico.",
            "error"
          );
        }
      },
    });
  };

  const handleDeleteEcosystem = (client: ClientMapping) => {
    setConfirmDialog({
      title: "Excluir Ecossistema",
      message: `Deseja realmente excluir o ecossistema "${client.display_name}" do banco de dados?`,
      confirmLabel: "Excluir Ecossistema",
      onConfirm: async () => {
        try {
          await apiFetch(`/api/v1/clients/${client.id}`, { method: "DELETE" });
          setClients((prev) => prev.filter((c) => c.id !== client.id));
          if (String(client.id) === selectedClientId) {
            setSelectedClientId("");
            setAuditData(null);
          }
          notify("Ecossistema excluído do banco de dados.", "warning");
        } catch (err) {
          notify(err instanceof Error ? err.message : "Erro ao excluir ecossistema.", "error");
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
      notify(`Permissão de ${targetUser.name} atualizada para ${newRole.toUpperCase()}.`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao atualizar permissão.", "error");
    }
  };

  const applyTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId);
    if (!tplId || !auditData) return;

    const tpl = templates.find((t) => String(t.id) === tplId);
    if (!tpl) return;

    setAuditData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        template_name: tpl.name,
        letterhead_id:
          tpl.letterhead_id !== undefined ? tpl.letterhead_id : (prev.letterhead_id ?? null),
        show_glpi_tickets: tpl.show_glpi_tickets,
        show_glpi_inventory: tpl.show_glpi_inventory,
        show_provimento_cnj: tpl.show_provimento_cnj,
        show_plantao_obito:
          tpl.show_plantao_obito !== undefined ? tpl.show_plantao_obito : prev.show_plantao_obito,
        show_bitdefender: tpl.show_bitdefender,
        show_backups: tpl.show_backups,
        executive_summary:
          tpl.default_executive_summary !== undefined && tpl.default_executive_summary !== null
            ? tpl.default_executive_summary
            : prev.executive_summary,
      };
    });
    notify(`Padrão "${tpl.name}" aplicado.`, "info");
  };

  const handleSaveTemplate = async () => {
    if (!auditData || !isAdmin) return;

    const trimmedName = newTplName.trim();
    const activeTpl = selectedTemplateId
      ? templates.find((t) => String(t.id) === selectedTemplateId)
      : undefined;

    if (!trimmedName && !activeTpl) {
      notify("Informe um nome para salvar o novo padrão ou selecione um padrão existente.", "warning");
      return;
    }

    const payload = {
      name: trimmedName || activeTpl!.name,
      show_glpi_tickets: auditData.show_glpi_tickets,
      show_glpi_inventory: auditData.show_glpi_inventory,
      show_provimento_cnj: auditData.show_provimento_cnj,
      show_plantao_obito: auditData.show_plantao_obito,
      show_bitdefender: auditData.show_bitdefender,
      show_backups: auditData.show_backups,
      letterhead_id: auditData.letterhead_id ?? null,
      default_executive_summary: auditData.executive_summary,
    };

    try {
      if (!trimmedName && activeTpl) {
        const updated = await apiFetch<ExtendedReportTemplate>(
          `/api/v1/templates/${activeTpl.id}`,
          {
            method: "PUT",
            body: JSON.stringify(payload),
          }
        );
        setTemplates((prev) => prev.map((t) => (t.id === activeTpl.id ? updated : t)));
        setAuditData((prev) => (prev ? { ...prev, template_name: updated.name } : prev));
        notify(`Padrão "${updated.name}" atualizado com timbrado e parecer!`, "success");
      } else {
        const saved = await apiFetch<ExtendedReportTemplate>("/api/v1/templates", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setTemplates((prev) => [...prev, saved]);
        setSelectedTemplateId(String(saved.id));
        setAuditData((prev) => (prev ? { ...prev, template_name: saved.name } : prev));
        setNewTplName("");
        notify(`Novo padrão "${saved.name}" salvo!`, "success");
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao salvar padrão.", "error");
    }
  };

  const handleUpdateTemplate = async (
    tpl: ReportTemplate,
    updates: {
      name: string;
      default_executive_summary: string;
      letterhead_id?: number | null;
    }
  ) => {
    try {
      const updated = await apiFetch<ExtendedReportTemplate>(`/api/v1/templates/${tpl.id}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
      setTemplates((prev) => prev.map((t) => (t.id === tpl.id ? updated : t)));
      if (selectedTemplateId === String(tpl.id)) {
        setAuditData((prev) => (prev ? { ...prev, template_name: updated.name } : prev));
      }
      notify(`Modelo "${updated.name}" atualizado!`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao atualizar modelo.", "error");
    }
  };

  const handleDeleteTemplate = async (tpl: ReportTemplate) => {
    setConfirmDialog({
      title: "Excluir Modelo de Relatório",
      message: `Deseja excluir definitivamente o modelo "${tpl.name}"?`,
      confirmLabel: "Excluir Modelo",
      onConfirm: async () => {
        try {
          await apiFetch(`/api/v1/templates/${tpl.id}`, { method: "DELETE" });
          setTemplates((prev) => prev.filter((t) => t.id !== tpl.id));
          if (selectedTemplateId === String(tpl.id)) {
            setSelectedTemplateId("");
          }
          notify("Modelo excluído com sucesso.", "warning");
        } catch (err) {
          notify(err instanceof Error ? err.message : "Erro ao excluir modelo.", "error");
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
      notify(err instanceof Error ? err.message : "Erro ao salvar papel timbrado.", "error");
    }
  };

  const handleDeleteLetterhead = async (lh: PdfLetterhead) => {
    setConfirmDialog({
      title: "Excluir Papel Timbrado",
      message: `Deseja excluir o papel timbrado "${lh.name}"?`,
      confirmLabel: "Excluir Timbrado",
      onConfirm: async () => {
        try {
          await apiFetch(`/api/v1/letterheads/${lh.id}`, { method: "DELETE" });
          setLetterheads((prev) => prev.filter((item) => item.id !== lh.id));
          setAuditData((prev) =>
            prev && prev.letterhead_id === lh.id ? { ...prev, letterhead_id: null } : prev
          );
          notify("Papel timbrado excluído.", "warning");
        } catch (err) {
          notify(err instanceof Error ? err.message : "Erro ao excluir papel timbrado.", "error");
        }
      },
    });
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
      notify("PDF gerado e arquivado no histórico!", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao gerar PDF.", "error");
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

  const navigateTo = (
    target: "home" | "audit" | "schedules" | "history" | "admin",
    navKey?: GlassyNavKey
  ) => {
    setTab(target);
    setAccountMenuOpen(false);
    if (navKey) {
      setActiveHeaderNav(navKey);
    } else if (target === "home") {
      setActiveHeaderNav("home");
    } else if (target === "audit") {
      setActiveHeaderNav("audit");
    } else if (target === "schedules") {
      setActiveHeaderNav("schedules");
    } else if (target === "admin") {
      setActiveHeaderNav("admin");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleGlassyNavClick = (key: GlassyNavKey) => {
    if (key === "account") {
      setAccountMenuOpen((prev) => !prev);
      setActiveHeaderNav("account");
      return;
    }
    setAccountMenuOpen(false);
    setActiveHeaderNav(key);
    if (key === "home") {
      setTab("home");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (key === "audit") {
      setTab("audit");
    } else if (key === "schedules") {
      setTab("schedules");
    } else if (key === "admin" && isAdmin) {
      setTab("admin");
    }
  };

  const glassyNavItems: { key: GlassyNavKey; label: string; icon: typeof Home }[] = [
    { key: "home", label: "Início", icon: Home },
    { key: "audit", label: "Estúdio", icon: FileText },
    { key: "schedules", label: "Agendamentos", icon: Mail },
    ...(isAdmin ? [{ key: "admin" as const, label: "Admin", icon: ShieldCheck }] : []),
    { key: "account", label: "Conta", icon: UserIcon },
  ];

  const railItems: {
    id: "home" | "audit" | "schedules" | "history" | "admin";
    label: string;
    icon: typeof FileText;
    badge?: number;
  }[] = [
    { id: "home", label: "Início (Softlan TI)", icon: Home },
    { id: "audit", label: "Estúdio de Auditoria", icon: FileText },
    { id: "schedules", label: "Agendamentos Gmail", icon: Mail },
    { id: "history", label: "Histórico de PDFs", icon: History, badge: history.length },
    ...(isAdmin ? [{ id: "admin" as const, label: "Administração", icon: ShieldCheck }] : []),
  ];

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

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      {/* SIDE NAV: ICON RAIL COMPACTO */}
      <aside
        aria-label="Navegação lateral rápida"
        className="hidden md:flex shrink-0 relative z-40 pl-3.5 py-4"
      >
        <div className="squircle-card w-[68px] h-[calc(100svh-2rem)] sticky top-4 flex flex-col items-center justify-between py-4 px-2">
          <div className="flex flex-col items-center gap-2.5 w-full">
            {railItems.map((item) => {
              const IconComp = item.icon;
              const isActive = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  title={item.label}
                  aria-label={item.label}
                  className={`group relative w-11 h-11 rounded-2xl flex items-center justify-center transition-all cursor-pointer ${
                    isActive
                      ? "theme-accent-bg shadow-lg"
                      : "theme-nav-inactive hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  <IconComp className="w-[18px] h-[18px]" />
                  {typeof item.badge === "number" && item.badge > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--accent)] text-white text-[9px] font-mono font-bold flex items-center justify-center shadow">
                      {item.badge}
                    </span>
                  )}
                  <span
                    style={{
                      backgroundColor: "var(--bg-surface-strong)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all absolute left-[calc(100%+12px)] whitespace-nowrap px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold theme-text-primary shadow-xl z-50"
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Botão de Tema com Popover no Icon Rail */}
          <div ref={themeMenuRef} className="relative flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => setThemeMenuOpen((prev) => !prev)}
              title="Alterar Aparência & Tema"
              aria-label="Alterar Aparência & Tema"
              className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-all cursor-pointer ${
                themeMenuOpen ? "theme-accent-bg" : "theme-pill hover:opacity-90"
              }`}
            >
              <Palette className="w-[18px] h-[18px]" />
            </button>

            <AnimatePresence>
              {themeMenuOpen && (
                <motion.div
                  data-lenis-prevent
                  initial={{ opacity: 0, x: -8, scale: 0.96 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: -8, scale: 0.96 }}
                  transition={{ duration: 0.16 }}
                  style={{
                    backgroundColor: "var(--bg-surface-strong)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="absolute left-[calc(100%+14px)] bottom-0 w-56 rounded-2xl border shadow-2xl p-2 space-y-1 z-50 max-h-72 overflow-y-auto overscroll-contain"
                >
                  <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-widest theme-text-muted">
                    Aparência &amp; Tema
                  </div>
                  {THEMES.map((t) => {
                    const selected = t.value === theme;
                    return (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => handleThemeChange(t.value)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs transition cursor-pointer ${
                          selected ? "bg-[var(--bg-hover)] font-bold" : "hover:bg-[var(--bg-hover)]"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate">{t.label}</div>
                          {t.sublabel && (
                            <div className="text-[10px] theme-text-muted truncate">
                              {t.sublabel}
                            </div>
                          )}
                        </div>
                        {selected && <Check className="w-3.5 h-3.5 theme-accent-text shrink-0" />}
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col justify-between relative z-10 min-h-[100svh]">
        <div className="w-full">
          {/* TOP BAR: MARCA À ESQUERDA + GLASSY NAVIGATION TAB NO CANTO SUPERIOR DIREITO */}
          <header className="sticky top-0 z-40 w-full px-[var(--gutter-inline)] pt-4 pb-1 flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => navigateTo("home", "home")}
              className="squircle-card interactive-card px-4 py-2.5 flex items-center gap-3 cursor-pointer"
              title="Voltar para a página inicial"
            >
              <SoftlanBrand subtitle="Monthly Audit" compact />
            </button>

            <div ref={accountMenuRef} className="relative ml-auto">
              <nav
                aria-label="Navegação principal"
                className="glassy-nav-dock rounded-2xl px-1.5 py-1 flex items-center gap-1"
              >
                {glassyNavItems.map((item) => {
                  const IconComp = item.icon;
                  const isActive =
                    (item.key === "account" && accountMenuOpen) ||
                    (item.key !== "account" && !accountMenuOpen && activeHeaderNav === item.key);

                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handleGlassyNavClick(item.key)}
                      title={item.label}
                      aria-label={item.label}
                      className={`relative px-3.5 py-2.5 rounded-xl flex items-center justify-center transition-colors cursor-pointer overflow-hidden ${
                        isActive
                          ? "text-[var(--accent)]"
                          : "theme-text-muted hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {isActive && (
                        <>
                          <motion.span
                            layoutId="glassy-nav-light-bar"
                            transition={SOFTLAN_SPRING}
                            className="nav-top-light-bar absolute top-0 left-2.5 right-2.5 h-[2.5px] rounded-full"
                          />
                          <motion.span
                            layoutId="glassy-nav-light-cone"
                            transition={SOFTLAN_SPRING}
                            className="nav-top-light-cone pointer-events-none absolute inset-0"
                          />
                        </>
                      )}
                      <IconComp className="w-[18px] h-[18px] relative z-10" />
                    </button>
                  );
                })}
              </nav>

              <AnimatePresence>
                {accountMenuOpen && (
                  <motion.div
                    variants={inputPopoverVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    style={{
                      backgroundColor: "var(--bg-surface-strong)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="absolute right-0 mt-1 w-64 rounded-2xl border shadow-2xl p-3 space-y-2 z-50 theme-text-primary"
                  >
                    <div
                      className="px-2 py-1.5 border-b flex items-center gap-2.5"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div className="w-8 h-8 rounded-full theme-accent-bg flex items-center justify-center font-bold text-xs uppercase shrink-0">
                        {user.name.slice(0, 2)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{user.name}</div>
                        <div className="text-[10px] font-mono theme-text-muted flex items-center gap-1 truncate">
                          {isAdmin ? (
                            <>
                              <Crown className="w-3 h-3 theme-accent-text shrink-0" /> Administrador
                            </>
                          ) : (
                            <>
                              <UserIcon className="w-3 h-3 shrink-0" /> Analista Emissor
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigateTo("history")}
                      className="ui-btn ui-btn-sm ui-btn-menu theme-nav-inactive"
                    >
                      <History className="w-4 h-4 theme-accent-text shrink-0" />
                      Histórico de PDFs ({history.length})
                    </button>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => navigateTo("admin", "admin")}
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
          </header>

          <main ref={mainContentRef} className="w-full px-[var(--gutter-inline)] py-5">
            <AnimatePresence mode="wait">
              {tab === "home" && (
                <HomeTab
                  userName={user.name}
                  clientsCount={clients.length}
                  historyCount={history.length}
                  templatesCount={templates.length}
                  isAdmin={isAdmin}
                  onNavigate={(target) => navigateTo(target)}
                />
              )}
              {tab === "audit" && (
                <motion.div
                  key="tab-audit"
                  variants={pageTransitionVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="space-y-5 w-full"
                >
                  {/* Barra de Seleção de Cliente e Competência (z-30 acima da barra de composição) */}
                  <section className="squircle-card p-5 grid md:grid-cols-12 gap-4 items-end relative z-30">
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
                          onClick={() => navigateTo("admin", "admin")}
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
                      className="space-y-5 relative z-10"
                    >
                      {/* Barra Horizontal Compacta: Seções do PDF + Template + Timbrado + Exportação */}
                      <section className="squircle-card scroll-card p-4 sm:p-5 space-y-4 relative z-20">
                        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <SlidersHorizontal className="w-4 h-4 theme-accent-text shrink-0" />
                            <div className="min-w-0">
                              <h2 className="text-xs font-bold uppercase tracking-wider truncate">
                                Composição do Relatório PDF ({auditData.client_name})
                              </h2>
                              <p className="text-[11px] theme-text-muted">
                                Ative ou oculte blocos do PDF, selecione o padrão/timbrado e baixe o
                                documento oficial assinado.
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <div className="w-full sm:w-52">
                              <AnimatedSelect
                                value={selectedTemplateId}
                                onChange={applyTemplate}
                                searchable={false}
                                placeholder="Aplicar padrão salvo..."
                                options={[
                                  { value: "", label: "Sem padrão (Manual)" },
                                  ...templates.map((t) => ({
                                    value: String(t.id),
                                    label: t.name,
                                  })),
                                ]}
                              />
                            </div>

                            <div className="w-full sm:w-56">
                              <AnimatedSelect
                                value={auditData.letterhead_id ? String(auditData.letterhead_id) : ""}
                                onChange={(val) =>
                                  setAuditData((prev) =>
                                    prev
                                      ? { ...prev, letterhead_id: val ? Number(val) : null }
                                      : prev
                                  )
                                }
                                searchable={false}
                                placeholder="Sem papel timbrado (Padrão)"
                                options={[
                                  { value: "", label: "Sem papel timbrado (Padrão)" },
                                  ...letterheads.map((lh) => ({
                                    value: String(lh.id),
                                    label: lh.name,
                                    sublabel: `Topo ${lh.margin_top_mm}mm • Base ${lh.margin_bottom_mm}mm`,
                                  })),
                                ]}
                              />
                            </div>

                            {isAdmin && (
                              <div className="flex items-center gap-2 w-full sm:w-auto">
                                <input
                                  type="text"
                                  value={newTplName}
                                  onChange={(e) => setNewTplName(e.target.value)}
                                  placeholder={
                                    selectedTemplateId
                                      ? "Novo nome (ou salve atual)..."
                                      : "Novo padrão..."
                                  }
                                  className="ui-control flex-1 sm:w-44"
                                />
                                <button
                                  type="button"
                                  onClick={handleSaveTemplate}
                                  className="ui-btn ui-btn-secondary px-3 shrink-0"
                                  title={
                                    newTplName.trim()
                                      ? "Salvar como novo padrão"
                                      : selectedTemplateId
                                        ? "Atualizar padrão selecionado"
                                        : "Salvar padrão"
                                  }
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
                              className="ui-btn theme-accent-bg shadow-lg w-full sm:w-auto"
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
                                  setAuditData((prev) =>
                                    prev ? { ...prev, [toggle.key]: !active } : prev
                                  )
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
                      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 relative z-10">
                        <div className="squircle-card scroll-card interactive-card p-5 flex flex-col justify-between">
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

                        <div className="squircle-card scroll-card interactive-card p-5 flex flex-col justify-between">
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

                        <div className="squircle-card scroll-card interactive-card p-5 flex flex-col justify-between">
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

                        <div className="squircle-card scroll-card interactive-card p-5 flex flex-col justify-between">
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
                              data-lenis-prevent
                              rows={6}
                              value={auditData.executive_summary || ""}
                              onChange={(e) =>
                                setAuditData((prev) =>
                                  prev ? { ...prev, executive_summary: e.target.value } : prev
                                )
                              }
                              className="w-full flex-1 min-h-[180px] theme-input rounded-xl p-4 text-sm leading-relaxed"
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
                                    <div
                                      data-lenis-prevent
                                      className="space-y-2 max-h-64 overflow-y-auto overscroll-contain pr-1"
                                    >
                                      {cnjTasks.map((task) => {
                                        const taskMeta = task as typeof task & {
                                          completed_date?: string;
                                        };
                                        const doneDate = formatTaskDayMonth(
                                          taskMeta.completed_date || task.date
                                        );
                                        return (
                                          <div
                                            key={task.id}
                                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl theme-pill text-xs"
                                          >
                                            <span className="leading-snug">{task.title}</span>
                                            <span
                                              className={`inline-flex items-center gap-1.5 font-semibold shrink-0 tabular-nums-strict ${
                                                task.completed ? "text-emerald-500" : "text-amber-500"
                                              }`}
                                            >
                                              <CheckCircle2 className="w-3.5 h-3.5" />
                                              {task.completed ? (
                                                <>
                                                  <span>Concluída</span>
                                                  {doneDate && (
                                                    <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 font-mono text-[10px]">
                                                      {doneDate}
                                                    </span>
                                                  )}
                                                </>
                                              ) : (
                                                "Em Execução"
                                              )}
                                            </span>
                                          </div>
                                        );
                                      })}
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
                                    className="p-4 rounded-2xl theme-pill interactive-card space-y-2.5"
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

              {tab === "schedules" && (
                <SchedulesTab
                  clients={clients}
                  templates={templates}
                  letterheads={letterheads}
                  onNotify={notify}
                  onBusyChange={setExporting}
                />
              )}

              {tab === "history" && (
                <HistoryTab
                  history={history}
                  isAdmin={isAdmin}
                  defaultMonth={referenceMonth}
                  onDeleteHistory={handleDeleteHistory}
                  onNotify={notify}
                />
              )}

              {tab === "admin" && isAdmin && (
                <AdminTab
                  clients={clients}
                  templates={templates}
                  letterheads={letterheads}
                  managedUsers={managedUsers}
                  onOpenAudit={(clientId) => {
                    setSelectedClientId(clientId);
                    navigateTo("audit", "audit");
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
                  onCreateLetterhead={handleCreateLetterhead}
                  onDeleteLetterhead={handleDeleteLetterhead}
                  onRoleToggle={handleRoleToggle}
                  onNotify={notify}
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
                : "Novo ecossistema criado e salvo!",
              "success"
            );
          }}
        />
      )}

      {/* Modal Padronizado de Confirmação de Exclusão */}
      <AnimatePresence>
        {confirmDialog && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={confirmDialog.title}
            data-lenis-prevent
            variants={modalBackdropVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(e) => {
              if (e.target === e.currentTarget && !confirmBusy) setConfirmDialog(null);
            }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-md p-4"
          >
            <motion.div
              variants={modalPanelVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              style={{
                backgroundColor: "var(--bg-surface-strong)",
                borderColor: "var(--border-strong)",
              }}
              className="squircle-card max-w-md w-full p-6 space-y-5 border shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-red-500/15 border border-red-500/30 flex items-center justify-center shrink-0 text-red-400">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold leading-snug">{confirmDialog.title}</h3>
                </div>
                <button
                  type="button"
                  disabled={confirmBusy}
                  onClick={() => setConfirmDialog(null)}
                  aria-label="Fechar confirmação"
                  className="h-8 w-8 flex items-center justify-center rounded-xl theme-nav-inactive cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs theme-text-muted leading-relaxed">{confirmDialog.message}</p>

              <div
                className="pt-3 border-t flex items-center justify-end gap-2.5"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <button
                  type="button"
                  disabled={confirmBusy}
                  onClick={() => setConfirmDialog(null)}
                  className="ui-btn ui-btn-sm ui-btn-secondary"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={confirmBusy}
                  onClick={async () => {
                    setConfirmBusy(true);
                    try {
                      await confirmDialog.onConfirm();
                      setConfirmDialog(null);
                    } finally {
                      setConfirmBusy(false);
                    }
                  }}
                  className="ui-btn ui-btn-sm bg-red-600 hover:bg-red-500 text-white shadow-lg"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {confirmBusy ? "Excluindo..." : confirmDialog.confirmLabel || "Confirmar"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}