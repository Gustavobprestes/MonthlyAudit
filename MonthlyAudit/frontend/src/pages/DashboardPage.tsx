import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  ChevronLeft,
  Cpu,
  Crown,
  Database,
  FileDown,
  FileImage,
  FileText,
  HardDrive,
  HeartPulse,
  History,
  Home,
  LayoutGrid,
  LogOut,
  Mail,
  Menu,
  Monitor,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  User as UserIcon,
  UserCheck,
  UserCog,
  X,
} from "lucide-react";
import "../styles/interactions.css";
import { AnimatedSelect } from "../components/AnimatedSelect";
import { ClientMappingModal } from "../components/ClientMappingModal";
import { ConfirmModal } from "../components/ConfirmModal";
import { HeroShaderCanvas } from "../components/HeroShaderCanvas";
import { MonthYearPicker } from "../components/MonthYearPicker";
import { SoftlanBrand } from "../components/SoftlanBrand";
import {
  CloudStorageNasIcon,
  EmptyAuditStudioIllustration,
  EndpointAntivirusIcon,
  ExternalBackupDriveIcon,
  IconBackupVault,
  IconBitdefenderShield,
  IconGlpiService,
  RackServerIcon,
  SuperellipseTile,
  WhatsAppIcon,
  WorkstationDesktopIcon,
} from "../components/SoftlanSystemIcons";
import { ToastStack, type ToastItem, type ToastTone } from "../components/ToastStack";
import { AdminTab } from "../features/dashboard/components/AdminTab";
import { ClientAccountsTab } from "../features/dashboard/components/ClientAccountsTab";
import { EcosystemsTab } from "../features/dashboard/components/EcosystemsTab";
import { HistoryTab } from "../features/dashboard/components/HistoryTab";
import { HomeTab } from "../features/dashboard/components/HomeTab";
import { PdfCustomizationTab } from "../features/dashboard/components/PdfCustomizationTab";
import { SchedulesTab } from "../features/dashboard/components/SchedulesTab";
import { WhatsAppTab } from "../features/dashboard/components/WhatsAppTab";
import { THEMES, isServerAsset, normalizeSearch } from "../features/dashboard/constants";
import { apiDownloadPdf, apiFetch } from "../lib/api";
import {
  inputPopoverVariants,
  pageTransitionVariants,
  SOFTLAN_SPRING,
} from "../lib/motion";
import type {
  AppTheme,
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
  UserProfile,
  WhatsappMessageTemplate,
} from "../types/audit";

gsap.registerPlugin(ScrollTrigger);

interface DashboardPageProps {
  user: UserProfile;
  onLogout: () => void;
}

interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: "danger" | "warning";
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

function SidebarToggleGlyph({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="2.5" y="3.5" width="15" height="13" rx="3.2" />
      <line x1="7.5" y1="3.5" x2="7.5" y2="16.5" />
    </svg>
  );
}

export function DashboardPage({ user, onLogout }: DashboardPageProps) {
  const isAdmin = user.role === "admin";

  const [theme, setTheme] = useState<AppTheme>(() => {
    const saved = localStorage.getItem("softlan_theme") as AppTheme | null;
    return saved && THEMES.some((t) => t.value === saved) ? saved : "softlan";
  });

  const [sidebarExpanded, setSidebarExpanded] = useState<boolean>(() => {
    return localStorage.getItem("softlan_sidebar_push") !== "collapsed";
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [tab, setTab] = useState<DashboardTabKey | "whatsapp">("home");
  const [auditSubView, setAuditSubView] = useState<"all" | "executive" | "backups" | "assets">(
    "all"
  );

  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [sidebarUserMenuOpen, setSidebarUserMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [bellMenuOpen, setBellMenuOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [quickSearchQuery, setQuickSearchQuery] = useState("");

  const accountMenuRef = useRef<HTMLDivElement>(null);
  const sidebarUserMenuRef = useRef<HTMLDivElement>(null);
  const themeMenuRef = useRef<HTMLDivElement>(null);
  const bellMenuRef = useRef<HTMLDivElement>(null);
  const quickSearchRef = useRef<HTMLDivElement>(null);
  const quickSearchInputRef = useRef<HTMLInputElement>(null);
  const mainContentRef = useRef<HTMLElement>(null);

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
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [referenceMonth, setReferenceMonth] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });

  const [scheduleTargetClientId, setScheduleTargetClientId] = useState<string | null>(null);
  const [accountTargetClient, setAccountTargetClient] = useState<ClientMapping | null>(null);

  const [assetSearch, setAssetSearch] = useState("");
  const [assetStatusFilter, setAssetStatusFilter] = useState<"all" | "protected" | "blocked">(
    "all"
  );

  const [auditData, setAuditData] = useState<AuditPayload | null>(null);
  const [collecting, setCollecting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientMapping | null>(null);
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
    localStorage.setItem("softlan_sidebar_push", sidebarExpanded ? "expanded" : "collapsed");
    const timer = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, 360);
    return () => window.clearTimeout(timer);
  }, [sidebarExpanded]);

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

        const tiltTargets = mainContentRef.current?.querySelectorAll(
          ".scroll-card, .squircle-card"
        );
        if (tiltTargets && tiltTargets.length > 0) {
          gsap.set(tiltTargets, {
            opacity: 0,
            y: 28,
            rotationX: -12,
            rotationY: 1.8,
            scale: 0.972,
            transformPerspective: 1100,
            transformOrigin: "50% 85%",
            force3D: true,
          });

          ScrollTrigger.batch(tiltTargets, {
            start: "top 92%",
            once: true,
            onEnter: (batch) => {
              gsap.to(batch, {
                opacity: 1,
                y: 0,
                rotationX: 0,
                rotationY: 0,
                scale: 1,
                duration: 0.64,
                stagger: 0.055,
                ease: "expo.out",
                force3D: true,
                overwrite: true,
                clearProps: "transform,transformOrigin",
              });
            },
          });
        }

        const rows = mainContentRef.current?.querySelectorAll("tbody tr");
        if (rows && rows.length > 0) {
          gsap.set(rows, {
            opacity: 0,
            y: 12,
            rotationX: -8,
            transformPerspective: 900,
            force3D: true,
          });
          ScrollTrigger.batch(rows, {
            start: "top 95%",
            once: true,
            onEnter: (batch) => {
              gsap.to(batch, {
                opacity: 1,
                y: 0,
                rotationX: 0,
                duration: 0.42,
                stagger: 0.022,
                ease: "power3.out",
                force3D: true,
                overwrite: true,
                clearProps: "transform",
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
  }, [
    tab,
    auditSubView,
    auditSessionKey,
    clients.length,
    clientAccounts.length,
    history.length,
    letterheads.length,
  ]);

  const handleThemeChange = (newTheme: AppTheme) => {
    if (newTheme === theme) return;
    setTheme(newTheme);
    setThemeMenuOpen(false);
  };

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (accountMenuRef.current && !accountMenuRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
      if (sidebarUserMenuRef.current && !sidebarUserMenuRef.current.contains(target)) {
        setSidebarUserMenuOpen(false);
      }
      if (themeMenuRef.current && !themeMenuRef.current.contains(target)) {
        setThemeMenuOpen(false);
      }
      if (bellMenuRef.current && !bellMenuRef.current.contains(target)) {
        setBellMenuOpen(false);
      }
      if (quickSearchRef.current && !quickSearchRef.current.contains(target)) {
        setQuickSearchOpen(false);
      }
    };

    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuickSearchOpen(true);
        window.setTimeout(() => quickSearchInputRef.current?.focus(), 40);
      } else if (e.key === "Escape") {
        setQuickSearchOpen(false);
        setAccountMenuOpen(false);
        setSidebarUserMenuOpen(false);
        setThemeMenuOpen(false);
        setBellMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleShortcut);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleShortcut);
    };
  }, []);

  const notify = (message: string, tone: ToastTone = "info") => {
    const autoTone: ToastTone =
      tone !== "info"
        ? tone
        : /erro|falha|não foi possível|inválid/i.test(message)
          ? "error"
          : /sucesso|salvo|enviado|conectad|atualizad|ativad|consolidada|criado|agendado|cadastrado/i.test(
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

  const refreshDigisacAndWhatsappTemplates = async () => {
    const [dSt, waTpls] = await Promise.all([
      apiFetch<DigisacStatus>("/api/v1/digisac/status").catch(() => null),
      apiFetch<WhatsappMessageTemplate[]>("/api/v1/whatsapp-templates").catch(() => []),
    ]);
    if (dSt) setDigisacStatus(dSt);
    setWhatsappTemplates(waTpls || []);
  };

  const loadInitialData = async () => {
    const [cList, accList, tList, hList, lhList, gStatus] = await Promise.all([
      apiFetch<ClientMapping[]>("/api/v1/clients"),
      apiFetch<ClientAccount[]>("/api/v1/client-accounts").catch(() => []),
      apiFetch<ReportTemplate[]>("/api/v1/templates"),
      apiFetch<HistoryRecord[]>("/api/v1/audit/history"),
      apiFetch<PdfLetterhead[]>("/api/v1/letterheads").catch(() => []),
      apiFetch<GmailStatus>("/api/v1/gmail/status").catch(() => null),
    ]);
    setClients(cList || []);
    setClientAccounts(accList || []);
    setTemplates(tList || []);
    setHistory(hList || []);
    setLetterheads(lhList || []);
    if (gStatus) setGmail(gStatus);

    await refreshDigisacAndWhatsappTemplates();

    if (isAdmin) {
      const uList = await apiFetch<ManagedUser[]>("/api/v1/admin/users").catch(() => []);
      setManagedUsers(uList || []);
    }
  };

  useEffect(() => {
    loadInitialData().catch(console.error);
  }, [isAdmin]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gmailParam = params.get("gmail");
    if (gmailParam === "connected") {
      setTab("admin");
      notify("Conta Gmail conectada com sucesso ao seu perfil!", "success");
      apiFetch<GmailStatus>("/api/v1/gmail/status")
        .then((st) => setGmail(st))
        .catch(() => {});
      window.history.replaceState({}, "", window.location.pathname);
    } else if (gmailParam === "error") {
      setTab("admin");
      notify("Não foi possível conectar a conta Gmail. Verifique as credenciais OAuth.", "error");
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  const navigateTo = (target: DashboardTabKey | "whatsapp") => {
    setTab(target);
    setAccountMenuOpen(false);
    setSidebarUserMenuOpen(false);
    setBellMenuOpen(false);
    setQuickSearchOpen(false);
    setMobileSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleConnectGmail = async () => {
    try {
      const res = await apiFetch<{ auth_url: string }>("/api/v1/gmail/connect");
      window.location.href = res.auth_url;
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao iniciar conexão com o Gmail.", "error");
    }
  };

  const handleDisconnectGmail = () => {
    setConfirmDialog({
      title: "Desconectar Conta Gmail",
      message: "Deseja desconectar sua conta Gmail dos envios manuais e agendados?",
      confirmLabel: "Desconectar",
      tone: "warning",
      onConfirm: async () => {
        try {
          await apiFetch("/api/v1/gmail/disconnect", { method: "POST" });
          setGmail((prev) => (prev ? { ...prev, connected: false, connected_at: null } : null));
          notify("Conta Gmail desconectada.", "warning");
        } catch (err) {
          notify(err instanceof Error ? err.message : "Erro ao desconectar Gmail.", "error");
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
      notify("Cartão de assinatura salvo no seu perfil!", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao salvar cartão de assinatura.", "error");
    }
  };

  const handleDeleteSignature = () => {
    setConfirmDialog({
      title: "Remover Cartão de Assinatura",
      message: "Deseja remover o cartão de assinatura salvo no seu perfil?",
      confirmLabel: "Remover Cartão",
      onConfirm: async () => {
        try {
          await apiFetch("/api/v1/gmail/signature", { method: "DELETE" });
          setGmail((prev) =>
            prev ? { ...prev, has_signature_card: false, signature_card_data: null } : prev
          );
          notify("Cartão de assinatura removido.", "warning");
        } catch (err) {
          notify(err instanceof Error ? err.message : "Erro ao remover cartão.", "error");
        }
      },
    });
  };

  const handleCollect = async () => {
    if (!selectedClientId) return;
    setCollecting(true);
    setTab("audit");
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
      title: "Excluir Cadastro de Titular",
      message: `Deseja excluir definitivamente o titular "${acc.holder_name}"? Os ecossistemas atrelados permanecerão ativos.`,
      confirmLabel: "Excluir Titular",
      onConfirm: async () => {
        try {
          await apiFetch(`/api/v1/client-accounts/${acc.id}`, { method: "DELETE" });
          setClientAccounts((prev) => prev.filter((a) => a.id !== acc.id));
          setClients((prev) =>
            prev.map((c) =>
              c.client_account_id === acc.id ? { ...c, client_account_id: null } : c
            )
          );
          notify("Cadastro de titular excluído.", "warning");
        } catch (err) {
          notify(err instanceof Error ? err.message : "Erro ao excluir titular.", "error");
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
          tpl.default_executive_summary && tpl.default_executive_summary.trim()
            ? tpl.default_executive_summary
            : prev.executive_summary,
      };
    });
    notify(`Modelo "${tpl.name}" aplicado ao relatório.`, "info");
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
  }) => {
    try {
      const saved = await apiFetch<ReportTemplate>("/api/v1/templates", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setTemplates((prev) => [...prev, saved]);
      notify(`Modelo "${saved.name}" criado com sucesso!`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Erro ao criar modelo.", "error");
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
    }
  ) => {
    try {
      const updated = await apiFetch<ReportTemplate>(`/api/v1/templates/${tpl.id}`, {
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

  const handleDeleteTemplate = (tpl: ReportTemplate) => {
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

  const handleDeleteLetterhead = (lh: PdfLetterhead) => {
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

  const selectedClientHolder = useMemo(() => {
    if (!selectedClientId) return null;
    const client = clients.find((c) => String(c.id) === selectedClientId);
    if (!client) return null;
    if (client.client_account_id) {
      const byId = clientAccounts.find((a) => a.id === client.client_account_id);
      if (byId) return byId;
    }
    return clientAccounts.find((a) => a.glpi_entity_id === client.glpi_entity_id) || null;
  }, [selectedClientId, clients, clientAccounts]);

  const dynamicPdfSectionNumbers = useMemo(() => {
    const map: Partial<Record<keyof AuditPayload, number>> = {};
    if (!auditData) return map;
    let counter = 0;
    if (auditData.show_bitdefender && auditData.bitdefender_summary) {
      counter += 1;
      map.show_bitdefender = counter;
    }
    if (
      auditData.show_backups &&
      auditData.backup_summary &&
      (auditData.backup_summary.active_channels?.length ?? 0) > 0
    ) {
      counter += 1;
      map.show_backups = counter;
    }
    if (auditData.show_glpi_tickets && auditData.glpi_summary) {
      counter += 1;
      map.show_glpi_tickets = counter;
    }
    if (auditData.show_provimento_cnj && auditData.provimento_cnj?.has_project) {
      counter += 1;
      map.show_provimento_cnj = counter;
    }
    return map;
  }, [auditData]);

  const WhatsAppNavIcon = ({ className = "w-[18px] h-[18px]" }: { className?: string }) => (
    <WhatsAppIcon size={18} className={className} />
  );

  const primaryNavTabs: {
    id: DashboardTabKey | "whatsapp";
    label: string;
    icon: any;
    badge?: number;
  }[] = [
    { id: "home", label: "Início", icon: Home },
    { id: "audit", label: "Estúdio", icon: FileText },
    { id: "whatsapp", label: "WhatsApp", icon: WhatsAppNavIcon },
    { id: "schedules", label: "Agendamentos", icon: Mail },
    { id: "history", label: "Histórico", icon: History, badge: history.length },
    ...(isAdmin
      ? [
          {
            id: "ecosystems" as const,
            label: "Ecossistemas",
            icon: Database,
            badge: clients.length,
          },
          {
            id: "accounts" as const,
            label: "Titulares",
            icon: Building2,
            badge: clientAccounts.length,
          },
          {
            id: "pdf-studio" as const,
            label: "Personalizar PDF",
            icon: FileImage,
          },
        ]
      : []),
  ];

  const adminNavItem = {
    id: "admin" as DashboardTabKey,
    label: "Admin",
    icon: isAdmin ? ShieldCheck : UserCog,
  };

  const allNavTabs = [...primaryNavTabs, adminNavItem];

  const quickSearchResults = useMemo(() => {
    const term = normalizeSearch(quickSearchQuery);
    const matchedTabs = allNavTabs.filter(
      (t) => !term || normalizeSearch(t.label).includes(term)
    );
    const matchedClients = clients
      .filter(
        (c) =>
          !term ||
          normalizeSearch(`${c.display_name} ${c.glpi_entity_id} ${c.zabbix_host_slug || ""}`).includes(
            term
          )
      )
      .slice(0, 6);
    return { matchedTabs, matchedClients };
  }, [quickSearchQuery, clients, isAdmin, history.length, clientAccounts.length]);

  const sectionToggles: { key: keyof AuditPayload; label: string }[] = [
    { key: "show_bitdefender", label: "Bitdefender EDR" },
    { key: "show_backups", label: "Backups (Zabbix/B2)" },
    { key: "show_glpi_tickets", label: "Chamados GLPI" },
    { key: "show_plantao_obito", label: "Plantão do Óbito" },
    { key: "show_provimento_cnj", label: "Provimento CNJ" },
    { key: "show_glpi_inventory", label: "Anexo Inventário" },
  ];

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

  const renderSidebarContent = (expanded: boolean, isMobile = false) => (
    <div className="push-sidebar-surface h-full rounded-[26px] flex flex-col justify-between p-3.5 select-none">
      <div className="space-y-4 min-h-0 flex flex-col flex-1">
        <div
          className={`flex items-center ${
            expanded ? "justify-between px-1 pt-0.5 gap-3" : "justify-center pt-0.5"
          }`}
        >
          {expanded ? (
            <button
              type="button"
              onClick={() => navigateTo("home")}
              className="flex items-center text-left min-w-0 flex-1 overflow-hidden cursor-pointer group"
            >
              <div className="origin-left scale-[0.9] max-w-full overflow-hidden">
                <SoftlanBrand subtitle="Monthly Audit" compact />
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarExpanded(true)}
              aria-label="Expandir navegação lateral"
              className="w-10 h-10 rounded-2xl border flex items-center justify-center theme-text-muted hover:text-[var(--accent)] hover:bg-[var(--bg-hover)] transition cursor-pointer"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <SidebarToggleGlyph className="w-4 h-4" />
            </button>
          )}

          {expanded && (
            <button
              type="button"
              onClick={() =>
                isMobile ? setMobileSidebarOpen(false) : setSidebarExpanded(false)
              }
              aria-label="Recolher navegação lateral"
              className="w-8 h-8 rounded-xl border flex items-center justify-center theme-text-muted hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition cursor-pointer shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {isMobile ? (
                <X className="w-4 h-4" />
              ) : (
                <SidebarToggleGlyph className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        <nav
          aria-label="Navegação lateral principal"
          className="sidebar-nav-scroll flex-1 overflow-y-auto space-y-1 pr-0.5"
        >
          {primaryNavTabs.map((item) => {
            const IconComp = item.icon;
            const isActive = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                aria-label={item.label}
                className={`group relative w-full ${
                  expanded ? "px-3.5 py-2.5 justify-between" : "h-11 justify-center"
                } rounded-2xl flex items-center gap-3 text-xs font-semibold transition-all cursor-pointer ${
                  isActive
                    ? "theme-accent-bg shadow-lg font-bold"
                    : "theme-text-muted hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <IconComp
                    className={`w-[18px] h-[18px] shrink-0 ${
                      item.id === "whatsapp" && !isActive ? "text-emerald-500" : ""
                    }`}
                  />
                  {expanded && <span className="truncate">{item.label}</span>}
                </div>

                {expanded && typeof item.badge === "number" && item.badge > 0 && (
                  <span
                    className={`min-w-[22px] h-[22px] px-1.5 rounded-full text-[10px] font-mono font-bold flex items-center justify-center tabular-nums-strict shrink-0 ${
                      isActive ? "bg-black/25 text-white" : "theme-pill theme-accent-text"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}

                {!expanded && typeof item.badge === "number" && item.badge > 0 && (
                  <span className="absolute top-1 right-1.5 w-2 h-2 rounded-full bg-[var(--accent)]" />
                )}
              </button>
            );
          })}

          <div
            className="my-2.5 border-t pt-2.5 space-y-1"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {(() => {
              const AdminIcon = adminNavItem.icon;
              const isAdminActive = tab === "admin";
              return (
                <button
                  type="button"
                  onClick={() => navigateTo("admin")}
                  aria-label="Admin"
                  className={`w-full ${
                    expanded ? "px-3.5 py-2.5 justify-start" : "h-11 justify-center"
                  } rounded-2xl flex items-center gap-3 text-xs font-semibold transition-all cursor-pointer ${
                    isAdminActive
                      ? "theme-accent-bg shadow-lg font-bold"
                      : "theme-text-muted hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  <AdminIcon className="w-[18px] h-[18px] shrink-0" />
                  {expanded && <span className="truncate">Admin</span>}
                </button>
              );
            })()}
          </div>
        </nav>
      </div>

      <div className="space-y-3 pt-2">
        {expanded ? (
          <div
            className="p-3.5 rounded-2xl border theme-pill relative"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="text-[11px] theme-text-muted font-medium">Parque Monitorado</div>
            <div className="text-xl font-black tabular-nums-strict mt-0.5">
              {clients.length}{" "}
              <span className="text-xs font-semibold theme-text-muted">ecossistemas</span>
            </div>
            <div className="text-[10px] font-mono theme-text-muted mt-1 tabular-nums-strict">
              {history.length} PDFs • Comp. {referenceMonth}
            </div>

            {!isMobile && (
              <button
                type="button"
                onClick={() => setSidebarExpanded(false)}
                aria-label="Recolher barra lateral"
                className="absolute right-3 bottom-3 w-7 h-7 rounded-full border flex items-center justify-center theme-text-muted hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition cursor-pointer"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ) : (
          !isMobile && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setSidebarExpanded(true)}
                aria-label="Expandir barra lateral"
                className="w-9 h-9 rounded-full border flex items-center justify-center theme-text-muted hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition cursor-pointer"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <ChevronLeft className="w-4 h-4 rotate-180" />
              </button>
            </div>
          )
        )}

        <div
          ref={sidebarUserMenuRef}
          className="relative pt-2.5 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div
            className={`flex items-center ${
              expanded ? "justify-between px-1" : "justify-center"
            } gap-2.5`}
          >
            <button
              type="button"
              onClick={() => setSidebarUserMenuOpen((prev) => !prev)}
              aria-label="Opções da conta"
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
            >
              {user.picture ? (
                <img
                  src={user.picture}
                  alt={user.name}
                  className="w-9 h-9 rounded-full object-cover shrink-0 border"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              ) : (
                <div className="w-9 h-9 rounded-full theme-accent-bg flex items-center justify-center font-bold text-xs uppercase shrink-0 shadow">
                  {user.name.slice(0, 2)}
                </div>
              )}

              {expanded && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold truncate group-hover:text-[var(--accent)] transition">
                    {user.name}
                  </div>
                  <div className="text-[10px] font-mono theme-text-muted truncate">
                    {user.sub}
                  </div>
                </div>
              )}
            </button>

            {expanded && (
              <button
                type="button"
                onClick={() => setSidebarUserMenuOpen((prev) => !prev)}
                aria-label="Menu do usuário"
                className="w-8 h-8 rounded-full flex items-center justify-center theme-text-muted hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition cursor-pointer shrink-0"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            )}
          </div>

          <AnimatePresence>
            {sidebarUserMenuOpen && (
              <motion.div
                variants={inputPopoverVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                style={{
                  backgroundColor: "var(--bg-surface-strong)",
                  borderColor: "var(--border-subtle)",
                }}
                className={`absolute ${
                  expanded
                    ? "left-0 right-0 bottom-[calc(100%+8px)]"
                    : "left-[calc(100%+12px)] bottom-0 w-56"
                } rounded-2xl border shadow-2xl p-2 space-y-1 z-50`}
              >
                <button
                  type="button"
                  onClick={() => navigateTo("admin")}
                  className="ui-btn ui-btn-sm ui-btn-menu theme-nav-inactive"
                >
                  <UserCog className="w-4 h-4 theme-accent-text shrink-0" />
                  Admin
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="ui-btn ui-btn-sm ui-btn-menu text-red-500"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  Encerrar Sessão
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );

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

      <aside
        aria-label="Menu lateral"
        style={{ width: sidebarExpanded ? 292 : 84 }}
        className="push-sidebar-shell hidden md:block shrink-0 relative z-30 pl-3 py-3"
      >
        <div className="sticky top-3 h-[calc(100svh-1.5rem)]">
          {renderSidebarContent(sidebarExpanded, false)}
        </div>
      </aside>

      <AnimatePresence>
        {mobileSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileSidebarOpen(false);
            }}
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm md:hidden p-3"
          >
            <motion.div
              initial={{ x: -292 }}
              animate={{ x: 0 }}
              exit={{ x: -292 }}
              transition={SOFTLAN_SPRING}
              className="w-[292px] h-full"
            >
              {renderSidebarContent(true, true)}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex-1 min-w-0 flex flex-col justify-between relative z-10 min-h-[100svh]">
        <div className="w-full">
          <header className="sticky top-0 z-40 w-full px-[var(--gutter-inline)] pt-3.5 pb-1.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 md:hidden">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                aria-label="Abrir navegação"
                className="header-utility-circle h-10 w-10 flex items-center justify-center cursor-pointer shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <div ref={quickSearchRef} className="relative hidden sm:block">
                <div
                  onClick={() => {
                    setQuickSearchOpen(true);
                    window.setTimeout(() => quickSearchInputRef.current?.focus(), 20);
                  }}
                  className="header-pill-dock rounded-full h-10 px-3.5 flex items-center gap-2.5 w-56 md:w-64 xl:w-72 cursor-text"
                >
                  <Search className="w-3.5 h-3.5 theme-text-muted shrink-0" />
                  <input
                    ref={quickSearchInputRef}
                    type="text"
                    value={quickSearchQuery}
                    onFocus={() => setQuickSearchOpen(true)}
                    onChange={(e) => {
                      setQuickSearchQuery(e.target.value);
                      setQuickSearchOpen(true);
                    }}
                    placeholder="Buscar clientes, abas..."
                    className="bg-transparent border-none outline-none text-xs w-full theme-text-primary placeholder:text-[var(--text-muted)]"
                  />
                  <kbd
                    className="px-1.5 py-0.5 rounded-md border text-[10px] font-mono theme-text-muted shrink-0"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    ⌘K
                  </kbd>
                </div>

                <AnimatePresence>
                  {quickSearchOpen && (
                    <motion.div
                      data-lenis-prevent
                      variants={inputPopoverVariants}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      style={{
                        backgroundColor: "var(--bg-surface-strong)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="absolute right-0 mt-2 w-80 rounded-2xl border shadow-2xl p-2.5 space-y-2 z-50 max-h-80 overflow-y-auto overscroll-contain"
                    >
                      <div className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider theme-text-muted">
                        Navegar para Aba
                      </div>
                      <div className="space-y-0.5">
                        {quickSearchResults.matchedTabs.map((t) => {
                          const IconComp = t.icon;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                setQuickSearchQuery("");
                                navigateTo(t.id);
                              }}
                              className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between text-xs hover:bg-[var(--bg-hover)] transition cursor-pointer"
                            >
                              <span className="flex items-center gap-2 font-semibold">
                                <IconComp className="w-3.5 h-3.5 theme-accent-text" />
                                {t.label}
                              </span>
                              <ArrowRight className="w-3 h-3 theme-text-muted" />
                            </button>
                          );
                        })}
                      </div>

                      {quickSearchResults.matchedClients.length > 0 && (
                        <>
                          <div
                            className="px-2 pt-2 border-t text-[10px] font-mono uppercase tracking-wider theme-text-muted"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            Clientes Mapeados
                          </div>
                          <div className="space-y-0.5">
                            {quickSearchResults.matchedClients.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => {
                                  setSelectedClientId(String(c.id));
                                  setQuickSearchQuery("");
                                  navigateTo("audit");
                                }}
                                className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between text-xs hover:bg-[var(--bg-hover)] transition cursor-pointer text-left"
                              >
                                <span className="truncate font-medium">{c.display_name}</span>
                                <span className="text-[10px] font-mono theme-text-muted shrink-0 ml-2">
                                  #{c.glpi_entity_id}
                                </span>
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <span
                aria-hidden="true"
                className="hidden sm:block h-5 w-px mx-0.5 shrink-0"
                style={{ backgroundColor: "var(--border-subtle)" }}
              />

              <div ref={themeMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setThemeMenuOpen((prev) => !prev)}
                  aria-label="Alterar tema visual"
                  className={`group header-utility-circle h-10 w-10 flex items-center justify-center cursor-pointer ${
                    themeMenuOpen ? "theme-accent-text" : "theme-text-muted"
                  }`}
                >
                  <Sun className="w-[18px] h-[18px]" />
                  {!themeMenuOpen && <span className="header-pill-tooltip">Aparência</span>}
                </button>

                <AnimatePresence>
                  {themeMenuOpen && (
                    <motion.div
                      data-lenis-prevent
                      variants={inputPopoverVariants}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      style={{
                        backgroundColor: "var(--bg-surface-strong)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="absolute right-0 mt-2 w-56 rounded-2xl border shadow-2xl p-2 space-y-1 z-50 max-h-72 overflow-y-auto overscroll-contain"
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
                              selected
                                ? "bg-[var(--bg-hover)] font-bold"
                                : "hover:bg-[var(--bg-hover)]"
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
                            {selected && (
                              <Check className="w-3.5 h-3.5 theme-accent-text shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div ref={bellMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setBellMenuOpen((prev) => !prev)}
                  aria-label="Status de integrações"
                  className="group header-utility-circle h-10 w-10 flex items-center justify-center cursor-pointer theme-text-muted"
                >
                  <Bell className="w-[18px] h-[18px]" />
                  <span
                    className={`absolute top-2 right-2.5 w-2 h-2 rounded-full ${
                      gmail?.connected ? "bg-emerald-400" : "bg-amber-400"
                    }`}
                  />
                  {!bellMenuOpen && <span className="header-pill-tooltip">Notificações</span>}
                </button>

                <AnimatePresence>
                  {bellMenuOpen && (
                    <motion.div
                      variants={inputPopoverVariants}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      style={{
                        backgroundColor: "var(--bg-surface-strong)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="absolute right-0 mt-2 w-72 rounded-2xl border shadow-2xl p-3.5 space-y-3 z-50 text-xs"
                    >
                      <div className="font-bold flex items-center justify-between">
                        <span>Status Operacional</span>
                        <span className="text-[10px] font-mono theme-text-muted">
                          {referenceMonth}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-xl theme-pill flex items-center justify-between gap-2">
                        <span className="theme-text-muted">Gmail OAuth</span>
                        {gmail?.connected ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Conectado
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => navigateTo("admin")}
                            className="text-amber-400 font-bold hover:underline cursor-pointer"
                          >
                            Conectar em Admin →
                          </button>
                        )}
                      </div>

                      <div className="p-2.5 rounded-xl theme-pill flex items-center justify-between gap-2">
                        <span className="theme-text-muted">Digisac WhatsApp</span>
                        {digisacStatus?.configured ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Conectado
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => navigateTo("admin")}
                            className="text-amber-400 font-bold hover:underline cursor-pointer"
                          >
                            Vincular em Admin →
                          </button>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-mono theme-text-muted px-1">
                        <span>PDFs Arquivados:</span>
                        <strong className="theme-text-primary">{history.length}</strong>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div ref={accountMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((prev) => !prev)}
                  aria-label="Conta do usuário"
                  className="h-10 w-10 rounded-full flex items-center justify-center font-bold text-xs uppercase cursor-pointer transition shadow-md border hover:scale-[1.03]"
                  style={{
                    backgroundColor:
                      "color-mix(in oklch, var(--accent) 24%, var(--bg-surface-strong))",
                    borderColor: "var(--border-strong)",
                    color: "var(--text-primary)",
                  }}
                >
                  {user.picture ? (
                    <img
                      src={user.picture}
                      alt={user.name}
                      className="w-full h-full rounded-full object-cover"
                    />
                  ) : (
                    user.name.slice(0, 2)
                  )}
                </button>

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
                      className="absolute right-0 mt-2 w-64 rounded-2xl border shadow-2xl p-3 space-y-1.5 z-50 theme-text-primary"
                    >
                      <div
                        className="px-2 py-1.5 mb-1 border-b flex items-center gap-2.5"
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
                                <Crown className="w-3 h-3 theme-accent-text shrink-0" />{" "}
                                Administrador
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
                        onClick={() => navigateTo("admin")}
                        className="ui-btn ui-btn-sm ui-btn-menu theme-nav-inactive"
                      >
                        <UserCog className="w-4 h-4 theme-accent-text shrink-0" />
                        Admin
                      </button>

                      <button
                        type="button"
                        onClick={() => navigateTo("history")}
                        className="ui-btn ui-btn-sm ui-btn-menu theme-nav-inactive"
                      >
                        <History className="w-4 h-4 theme-accent-text shrink-0" />
                        Histórico ({history.length})
                      </button>

                      <button
                        type="button"
                        onClick={onLogout}
                        className="ui-btn ui-btn-sm ui-btn-menu text-red-500"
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

          <main ref={mainContentRef} className="w-full px-[var(--gutter-inline)] py-5">
            <AnimatePresence mode="wait">
              {tab === "home" && (
                <motion.div
                  key="tab-home-wrapper"
                  variants={pageTransitionVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="space-y-6 w-full"
                >
                  <HomeTab
                    userName={user.name}
                    clientsCount={clients.length}
                    historyCount={history.length}
                    templatesCount={templates.length}
                    isAdmin={isAdmin}
                    onNavigate={(target) =>
                      navigateTo(target === "admin" ? "ecosystems" : target)
                    }
                  />

                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-mono uppercase tracking-widest theme-text-muted">
                        Módulos de Gestão &amp; Operação
                      </h2>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => navigateTo("ecosystems")}
                            className="squircle-card scroll-card interactive-card p-5 text-left flex flex-col justify-between gap-3 cursor-pointer"
                          >
                            <div className="flex items-center justify-between">
                              <SuperellipseTile size="sm" tone="accent">
                                <Database className="w-5 h-5 theme-accent-text" />
                              </SuperellipseTile>
                              <span className="text-xs font-mono font-bold theme-accent-text tabular-nums-strict">
                                {clients.length} ativos
                              </span>
                            </div>
                            <div>
                              <h3 className="text-sm font-bold flex items-center gap-1.5">
                                Ecossistemas <ArrowRight className="w-3.5 h-3.5 theme-accent-text" />
                              </h3>
                              <p className="text-xs theme-text-muted mt-1 leading-relaxed">
                                Gestão centralizada de vínculos entre GLPI, Bitdefender, Zabbix e
                                Titular.
                              </p>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => navigateTo("accounts")}
                            className="squircle-card scroll-card interactive-card p-5 text-left flex flex-col justify-between gap-3 cursor-pointer"
                          >
                            <div className="flex items-center justify-between">
                              <SuperellipseTile size="sm" tone="emerald">
                                <Building2 className="w-5 h-5 text-emerald-500" />
                              </SuperellipseTile>
                              <span className="text-xs font-mono font-bold text-emerald-500 tabular-nums-strict">
                                {clientAccounts.length} titulares
                              </span>
                            </div>
                            <div>
                              <h3 className="text-sm font-bold flex items-center gap-1.5">
                                Titulares &amp; Contas{" "}
                                <ArrowRight className="w-3.5 h-3.5 text-emerald-500" />
                              </h3>
                              <p className="text-xs theme-text-muted mt-1 leading-relaxed">
                                Classe, Titular, múltiplos e-mails, WhatsApp, CNS, CPF/CNPJ e
                                importação do GLPI.
                              </p>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => navigateTo("pdf-studio")}
                            className="squircle-card scroll-card interactive-card p-5 text-left flex flex-col justify-between gap-3 cursor-pointer"
                          >
                            <div className="flex items-center justify-between">
                              <SuperellipseTile size="sm" tone="sky">
                                <FileImage className="w-5 h-5 text-sky-400" />
                              </SuperellipseTile>
                              <span className="text-xs font-mono font-bold text-sky-400 tabular-nums-strict">
                                {templates.length} modelos • {letterheads.length} timbrados
                              </span>
                            </div>
                            <div>
                              <h3 className="text-sm font-bold flex items-center gap-1.5">
                                Personalizar PDF{" "}
                                <ArrowRight className="w-3.5 h-3.5 text-sky-400" />
                              </h3>
                              <p className="text-xs theme-text-muted mt-1 leading-relaxed">
                                Modelos de relatório, mensagens padrão WhatsApp e papéis timbrados
                                A4.
                              </p>
                            </div>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => navigateTo("whatsapp")}
                        className="squircle-card scroll-card interactive-card p-5 text-left flex flex-col justify-between gap-3 cursor-pointer"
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
                            {digisacStatus?.configured ? "Digisac Ativo" : "Vincular Digisac"}
                          </span>
                        </div>
                        <div>
                          <h3 className="text-sm font-bold flex items-center gap-1.5">
                            Central WhatsApp <ArrowRight className="w-3.5 h-3.5 text-emerald-500" />
                          </h3>
                          <p className="text-xs theme-text-muted mt-1 leading-relaxed">
                            Disparos individuais, envios em lote com cadência segura e logs
                            Digisac.
                          </p>
                        </div>
                      </button>
                    </div>
                  </section>
                </motion.div>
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
                  <section className="squircle-card p-5 space-y-3 relative z-30">
                    <div className="grid md:grid-cols-12 gap-4 items-end">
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
                    </div>

                    {selectedClientHolder && (
                      <div
                        className="pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <span className="inline-flex items-center gap-2 theme-text-muted">
                          <UserCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                          Titular:{" "}
                          <strong className="theme-text-primary">
                            {selectedClientHolder.holder_name}
                          </strong>{" "}
                          ({selectedClientHolder.registry_class})
                          {selectedClientHolder.cns_code
                            ? ` • CNS ${selectedClientHolder.cns_code}`
                            : ""}
                        </span>
                        {selectedClientHolder.emails.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setScheduleTargetClientId(selectedClientId);
                              navigateTo("schedules");
                            }}
                            className="font-semibold theme-accent-text hover:underline cursor-pointer"
                          >
                            Agendar envio ({selectedClientHolder.emails[0]}) →
                          </button>
                        )}
                      </div>
                    )}
                  </section>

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
                          onClick={() => navigateTo("ecosystems")}
                          className="ui-btn theme-accent-bg"
                        >
                          <Plus className="w-4 h-4" />
                          Ir para Ecossistemas e Vincular Cliente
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
                      <section className="squircle-card scroll-card p-4 sm:p-5 space-y-4 relative z-20">
                        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <SlidersHorizontal className="w-4 h-4 theme-accent-text shrink-0" />
                            <div className="min-w-0">
                              <h2 className="text-xs font-bold uppercase tracking-wider truncate">
                                Composição do Relatório PDF ({auditData.client_name})
                              </h2>
                              <p className="text-[11px] theme-text-muted">
                                Os blocos selecionados abaixo são numerados sequencialmente (1, 2,
                                3...) no PDF mantendo a ordem oficial.
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <div className="w-full sm:w-52">
                              <AnimatedSelect
                                value={selectedTemplateId}
                                onChange={applyTemplate}
                                searchable={false}
                                placeholder="Aplicar modelo salvo..."
                                options={[
                                  { value: "", label: "Sem modelo (Manual)" },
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
                              <button
                                type="button"
                                onClick={() => navigateTo("pdf-studio")}
                                className="ui-btn ui-btn-secondary"
                              >
                                <FileImage className="w-4 h-4 theme-accent-text" />
                                Personalizar PDF
                              </button>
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

                        <div
                          className="flex flex-wrap items-center gap-2 pt-3 border-t"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          {sectionToggles.map((toggle) => {
                            const active = Boolean(auditData[toggle.key]);
                            const sectionNum = dynamicPdfSectionNumbers[toggle.key];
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
                                {sectionNum ? (
                                  <span className="px-1.5 py-0.5 rounded bg-black/25 font-mono text-[10px] font-black tabular-nums-strict">
                                    {sectionNum}.
                                  </span>
                                ) : (
                                  <span
                                    className={`w-2 h-2 rounded-full ${
                                      active ? "bg-white" : "bg-current opacity-40"
                                    }`}
                                  />
                                )}
                                {toggle.label}
                              </button>
                            );
                          })}
                        </div>
                      </section>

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
                            <span className="font-mono uppercase">SLA Backups (Mês)</span>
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
                                        const doneDate = formatTaskDayMonth(
                                          task.completed_date || task.date
                                        );
                                        return (
                                          <div
                                            key={task.id}
                                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl theme-pill text-xs"
                                          >
                                            <span className="leading-snug">{task.title}</span>
                                            <span
                                              className={`inline-flex items-center gap-1.5 font-semibold shrink-0 tabular-nums-strict ${
                                                task.completed
                                                  ? "text-emerald-500"
                                                  : "text-amber-500"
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
                                 {(auditData.backup_summary.disk_usage ?? []).map((d) => {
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

              {tab === "whatsapp" && (
                <WhatsAppTab
                  clients={enrichedClientsWithHolders}
                  history={mappedHistoryItemsForWhatsapp}
                  reportTemplates={templates}
                  letterheads={letterheads}
                  whatsappTemplates={whatsappTemplates}
                  digisacStatus={digisacStatus}
                  onRefreshDigisac={refreshDigisacAndWhatsappTemplates}
                  onNavigateTab={(t) =>
                    navigateTo(t === "pdf-customization" ? "pdf-studio" : (t as any))
                  }
                  onToast={(type, message) => notify(message, type)}
                />
              )}

              {tab === "schedules" && (
                <SchedulesTab
                  clients={clients}
                  clientAccounts={clientAccounts}
                  templates={templates}
                  letterheads={letterheads}
                  whatsappTemplates={whatsappTemplates}
                  gmail={gmail}
                  digisacStatus={digisacStatus}
                  preselectedClientId={scheduleTargetClientId}
                  onClearPreselectedClient={() => setScheduleTargetClientId(null)}
                  onOpenGmailSettings={() => navigateTo("admin")}
                  onNotify={notify}
                  onBusyChange={setExporting}
                />
              )}

              {tab === "history" && (
                <HistoryTab
                  history={history}
                  clients={clients}
                  clientAccounts={clientAccounts}
                  whatsappTemplates={whatsappTemplates}
                  digisacStatus={digisacStatus}
                  isAdmin={isAdmin}
                  defaultMonth={referenceMonth}
                  onDeleteHistory={handleDeleteHistory}
                  onNotify={notify}
                />
              )}

              {tab === "ecosystems" && isAdmin && (
                <EcosystemsTab
                  clients={clients}
                  clientAccounts={clientAccounts}
                  templates={templates}
                  whatsappTemplates={whatsappTemplates}
                  digisacStatus={digisacStatus}
                  defaultMonth={referenceMonth}
                  onOpenAudit={(clientId) => {
                    setSelectedClientId(clientId);
                    navigateTo("audit");
                  }}
                  onOpenScheduleForClient={(clientId) => {
                    setScheduleTargetClientId(clientId);
                    navigateTo("schedules");
                  }}
                  onOpenCreateAccountForClient={(client) => {
                    setAccountTargetClient(client);
                    navigateTo("accounts");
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
                  onNotify={notify}
                />
              )}

              {tab === "accounts" && isAdmin && (
                <ClientAccountsTab
                  clients={clients}
                  clientAccounts={clientAccounts}
                  preselectedClient={accountTargetClient}
                  onClearPreselectedClient={() => setAccountTargetClient(null)}
                  onAccountSaved={handleAccountSaved}
                  onDeleteAccount={handleDeleteAccount}
                  onSendToAccount={(clientId) => {
                    setScheduleTargetClientId(clientId);
                    navigateTo("schedules");
                  }}
                  onNotify={notify}
                />
              )}

              {tab === "pdf-studio" && isAdmin && (
                <PdfCustomizationTab
                  templates={templates}
                  letterheads={letterheads}
                  whatsappTemplates={whatsappTemplates}
                  onRefreshWhatsappTemplates={refreshDigisacAndWhatsappTemplates}
                  onCreateTemplate={handleCreateTemplate}
                  onUpdateTemplate={handleUpdateTemplate}
                  onDeleteTemplate={handleDeleteTemplate}
                  onCreateLetterhead={handleCreateLetterhead}
                  onDeleteLetterhead={handleDeleteLetterhead}
                  onNotify={notify}
                />
              )}

              {tab === "admin" && (
                <AdminTab
                  user={user}
                  isAdmin={isAdmin}
                  gmail={gmail}
                  managedUsers={managedUsers}
                  onConnectGmail={handleConnectGmail}
                  onDisconnectGmail={handleDisconnectGmail}
                  onSaveSignature={handleSaveSignature}
                  onDeleteSignature={handleDeleteSignature}
                  onRoleToggle={handleRoleToggle}
                  onRefreshDigisac={refreshDigisacAndWhatsappTemplates}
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
          clientAccounts={clientAccounts}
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

      <ConfirmModal
        open={Boolean(confirmDialog)}
        title={confirmDialog?.title || ""}
        message={confirmDialog?.message || ""}
        confirmLabel={confirmDialog?.confirmLabel}
        tone={confirmDialog?.tone || "danger"}
        busy={confirmBusy}
        onClose={() => {
          if (!confirmBusy) setConfirmDialog(null);
        }}
        onConfirm={async () => {
          if (!confirmDialog) return;
          setConfirmBusy(true);
          try {
            await confirmDialog.onConfirm();
            setConfirmDialog(null);
          } finally {
            setConfirmBusy(false);
          }
        }}
      />
    </div>
  );
}