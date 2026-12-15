import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  Crown,
  Database,
  FileImage,
  FileText,
  History,
  Home,
  LogOut,
  Mail,
  Menu,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  User as UserIcon,
  UserCog,
} from "lucide-react";
import { WhatsAppIcon } from "../../../components/SoftlanSystemIcons";
import { inputPopoverVariants } from "../../../lib/motion";
import type {
  AppTheme,
  ClientMapping,
  DashboardTabKey,
  DigisacStatus,
  GmailStatus,
  UserProfile,
} from "../../../types/audit";
import { THEMES, normalizeSearch } from "../constants";

interface DashboardHeaderProps {
  user: UserProfile;
  isAdmin: boolean;
  theme: AppTheme;
  interactiveBg?: boolean;
  clients: ClientMapping[];
  historyCount: number;
  referenceMonth: string;
  gmail: GmailStatus | null;
  digisacStatus: DigisacStatus | null;
  onThemeChange: (nextTheme: AppTheme) => void;
  onInteractiveBgChange?: (nextEnabled: boolean) => void;
  onNavigate: (target: DashboardTabKey) => void;
  onOpenPreferences: () => void;
  onSelectClientForAudit: (clientId: string) => void;
  onOpenMobileSidebar: () => void;
  onLogout: () => void;
}

function WhatsAppSearchIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return <WhatsAppIcon size={14} className={className} />;
}

export function DashboardHeader({
  user,
  isAdmin,
  theme,
  clients,
  historyCount,
  referenceMonth,
  gmail,
  digisacStatus,
  onThemeChange,
  onNavigate,
  onOpenPreferences,
  onSelectClientForAudit,
  onOpenMobileSidebar,
  onLogout,
}: DashboardHeaderProps) {
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [bellMenuOpen, setBellMenuOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [quickSearchQuery, setQuickSearchQuery] = useState("");

  const accountMenuRef = useRef<HTMLDivElement>(null);
  const themeMenuRef = useRef<HTMLDivElement>(null);
  const bellMenuRef = useRef<HTMLDivElement>(null);
  const quickSearchRef = useRef<HTMLDivElement>(null);
  const quickSearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (accountMenuRef.current && !accountMenuRef.current.contains(target)) {
        setAccountMenuOpen(false);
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

    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setQuickSearchOpen(true);
        window.setTimeout(() => quickSearchInputRef.current?.focus(), 40);
      } else if (event.key === "Escape") {
        setQuickSearchOpen(false);
        setAccountMenuOpen(false);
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

  const allNavTabs = useMemo(
    () => [
      { id: "home" as const, label: "Início", icon: Home },
      { id: "audit" as const, label: "Estúdio", icon: FileText },
      { id: "whatsapp" as const, label: "WhatsApp", icon: WhatsAppSearchIcon },
      { id: "schedules" as const, label: "Agendamentos", icon: Mail },
      { id: "history" as const, label: "Histórico", icon: History },
      ...(isAdmin
        ? [
            { id: "ecosystems" as const, label: "Clientes", icon: Database },
            { id: "accounts" as const, label: "Titulares", icon: Building2 },
            { id: "pdf-studio" as const, label: "Modelos de PDF", icon: FileImage },
          ]
        : []),
      { id: "admin" as const, label: "Configurações", icon: isAdmin ? ShieldCheck : UserCog },
    ],
    [isAdmin]
  );

  const quickSearchResults = useMemo(() => {
    const term = normalizeSearch(quickSearchQuery);
    const matchedTabs = allNavTabs.filter(
      (item) => !term || normalizeSearch(item.label).includes(term)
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
  }, [quickSearchQuery, clients, allNavTabs]);

  const handleNavigateAndClose = (target: DashboardTabKey) => {
    setAccountMenuOpen(false);
    setBellMenuOpen(false);
    setQuickSearchOpen(false);
    onNavigate(target);
  };

  return (
    <header className="sticky top-0 z-40 w-full px-[var(--gutter-inline)] pt-3.5 pb-1.5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 md:hidden">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label="Abrir menu"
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
              onChange={(event) => {
                setQuickSearchQuery(event.target.value);
                setQuickSearchOpen(true);
              }}
              placeholder="Buscar clientes ou telas..."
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
                  Ir para
                </div>
                <div className="space-y-0.5">
                  {quickSearchResults.matchedTabs.map((item) => {
                    const IconComp = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setQuickSearchQuery("");
                          handleNavigateAndClose(item.id);
                        }}
                        className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between text-xs hover:bg-[var(--bg-hover)] transition cursor-pointer"
                      >
                        <span className="flex items-center gap-2 font-medium">
                          <IconComp className="w-3.5 h-3.5 theme-accent-text" />
                          {item.label}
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
                      Clientes cadastrados
                    </div>
                    <div className="space-y-0.5">
                      {quickSearchResults.matchedClients.map((client) => (
                        <button
                          key={client.id}
                          type="button"
                          onClick={() => {
                            setQuickSearchQuery("");
                            setQuickSearchOpen(false);
                            onSelectClientForAudit(String(client.id));
                          }}
                          className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between text-xs hover:bg-[var(--bg-hover)] transition cursor-pointer text-left"
                        >
                          <span className="truncate font-medium">{client.display_name}</span>
                          <span className="text-[10px] font-mono theme-text-muted shrink-0 ml-2">
                            #{client.glpi_entity_id}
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
            aria-label="Trocar tema"
            className={`group header-utility-circle h-10 w-10 flex items-center justify-center cursor-pointer ${
              themeMenuOpen ? "theme-accent-text" : "theme-text-muted"
            }`}
          >
            <Sun className="w-[18px] h-[18px]" />
            {!themeMenuOpen && <span className="header-pill-tooltip">Tema</span>}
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
                className="absolute right-0 mt-2 w-64 sm:w-72 rounded-2xl border shadow-2xl p-2 z-50 flex flex-col gap-1"
              >
                <div className="px-2.5 pt-1 text-[10px] font-mono uppercase tracking-widest theme-text-muted">
                  Tema visual
                </div>

                <div
                  data-lenis-prevent
                  className="space-y-1 max-h-64 overflow-y-auto overscroll-contain pr-0.5"
                >
                  {THEMES.map((item) => {
                    const selected = item.value === theme;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => {
                          onThemeChange(item.value);
                          setThemeMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs transition cursor-pointer theme-text-primary ${
                          selected
                            ? "bg-[var(--bg-hover)] font-bold"
                            : "hover:bg-[var(--bg-hover)]"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-semibold theme-text-primary">
                              {item.label}
                            </span>
                            {item.swatches && (
                              <span
                                className="inline-flex items-center -space-x-1 shrink-0"
                                title="Paleta 60% Fundo · 30% Apoio · 10% Destaque"
                              >
                                {item.swatches.map((hex, i) => (
                                  <span
                                    key={`${item.value}-${hex}-${i}`}
                                    style={{ backgroundColor: hex }}
                                    className="w-3 h-3 rounded-full border border-black/30 shadow-sm"
                                  />
                                ))}
                              </span>
                            )}
                          </div>
                          {item.sublabel && (
                            <div className="text-[10px] theme-text-muted truncate mt-0.5">
                              {item.sublabel}
                            </div>
                          )}
                        </div>
                        {selected && <Check className="w-3.5 h-3.5 theme-accent-text shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div ref={bellMenuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setBellMenuOpen((prev) => !prev)}
            aria-label="Status das conexões"
            className="group header-utility-circle h-10 w-10 flex items-center justify-center cursor-pointer theme-text-muted"
          >
            <Bell className="w-[18px] h-[18px]" />
            <span
              className={`absolute top-2 right-2.5 w-2 h-2 rounded-full ${
                gmail?.connected ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {!bellMenuOpen && <span className="header-pill-tooltip">Conexões</span>}
          </button>

          <AnimatePresence>
            {bellMenuOpen && (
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
                className="absolute right-0 mt-2 w-72 rounded-2xl border shadow-2xl p-3.5 space-y-3 z-50 text-xs"
              >
                <div className="font-bold flex items-center justify-between">
                  <span>Conexões da conta</span>
                  <span className="text-[10px] font-mono theme-text-muted">{referenceMonth}</span>
                </div>

                <div className="p-2.5 rounded-xl theme-pill flex items-center justify-between gap-2">
                  <span className="theme-text-muted">Gmail</span>
                  {gmail?.connected ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Conectado
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleNavigateAndClose("admin")}
                      className="text-amber-400 font-bold hover:underline cursor-pointer"
                    >
                      Conectar agora →
                    </button>
                  )}
                </div>

                <div className="p-2.5 rounded-xl theme-pill flex items-center justify-between gap-2">
                  <span className="theme-text-muted">WhatsApp (Digisac)</span>
                  {digisacStatus?.configured ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Conectado
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleNavigateAndClose("admin")}
                      className="text-amber-400 font-bold hover:underline cursor-pointer"
                    >
                      Configurar →
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono theme-text-muted px-1">
                  <span>PDFs no histórico:</span>
                  <strong className="theme-text-primary">{historyCount}</strong>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div ref={accountMenuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setAccountMenuOpen((prev) => !prev)}
            aria-label="Sua conta"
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
                data-lenis-prevent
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
                          <Crown className="w-3 h-3 theme-accent-text shrink-0" /> Administrador
                        </>
                      ) : (
                        <>
                          <UserIcon className="w-3 h-3 shrink-0" /> Analista
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onOpenPreferences();
                  }}
                  className="ui-btn ui-btn-sm ui-btn-menu theme-nav-inactive"
                >
                  <SlidersHorizontal className="w-4 h-4 theme-accent-text shrink-0" />
                  Preferências visuais
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigateAndClose("admin")}
                  className="ui-btn ui-btn-sm ui-btn-menu theme-nav-inactive"
                >
                  <UserCog className="w-4 h-4 theme-accent-text shrink-0" />
                  Conta e Admin
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigateAndClose("history")}
                  className="ui-btn ui-btn-sm ui-btn-menu theme-nav-inactive"
                >
                  <History className="w-4 h-4 theme-accent-text shrink-0" />
                  Histórico ({historyCount})
                </button>

                <button
                  type="button"
                  onClick={onLogout}
                  className="ui-btn ui-btn-sm ui-btn-menu text-red-500"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  Sair
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}