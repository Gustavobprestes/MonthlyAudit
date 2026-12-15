import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Building2,
  ChevronLeft,
  Database,
  FileImage,
  FileText,
  History,
  Home,
  LogOut,
  Mail,
  MoreHorizontal,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { SoftlanBrand } from "../../../components/SoftlanBrand";
import { WhatsAppIcon } from "../../../components/SoftlanSystemIcons";
import { inputPopoverVariants, SOFTLAN_SPRING } from "../../../lib/motion";
import type { DashboardTabKey, UserProfile } from "../../../types/audit";

interface DashboardSidebarProps {
  user: UserProfile;
  isAdmin: boolean;
  tab: DashboardTabKey;
  expanded: boolean;
  mobileOpen: boolean;
  clientsCount: number;
  accountsCount: number;
  historyCount: number;
  referenceMonth: string;
  onToggleExpanded: (next: boolean) => void;
  onCloseMobile: () => void;
  onNavigate: (target: DashboardTabKey) => void;
  onOpenPreferences: () => void;
  onLogout: () => void;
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

function WhatsAppNavIcon({ className = "w-[18px] h-[18px]" }: { className?: string }) {
  return <WhatsAppIcon size={18} className={className} />;
}

export function DashboardSidebar({
  user,
  isAdmin,
  tab,
  expanded,
  mobileOpen,
  clientsCount,
  accountsCount,
  historyCount,
  referenceMonth,
  onToggleExpanded,
  onCloseMobile,
  onNavigate,
  onOpenPreferences,
  onLogout,
}: DashboardSidebarProps) {
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setUserMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  const primaryNavTabs: {
    id: DashboardTabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: "home", label: "Início", icon: Home },
    { id: "audit", label: "Estúdio", icon: FileText },
    { id: "whatsapp", label: "WhatsApp", icon: WhatsAppNavIcon },
    { id: "schedules", label: "Agendamentos", icon: Mail },
    { id: "history", label: "Histórico", icon: History, badge: historyCount },
    ...(isAdmin
      ? [
          { id: "ecosystems" as const, label: "Clientes", icon: Database, badge: clientsCount },
          { id: "accounts" as const, label: "Titulares", icon: Building2, badge: accountsCount },
          { id: "pdf-studio" as const, label: "Modelos de PDF", icon: FileImage },
        ]
      : []),
  ];

  const renderContent = (isExpanded: boolean, isMobile = false) => (
    <div className="push-sidebar-surface h-full rounded-[26px] flex flex-col justify-between p-3.5 select-none">
      <div className="space-y-4 min-h-0 flex flex-col flex-1">
        <div
          className={`shrink-0 flex items-center ${
            isExpanded ? "justify-between px-1 pt-0.5 gap-3" : "justify-center pt-0.5"
          }`}
        >
          {isExpanded ? (
            <button
              type="button"
              onClick={() => onNavigate("home")}
              className="flex items-center text-left min-w-0 flex-1 overflow-hidden cursor-pointer group"
            >
              <div className="origin-left scale-[0.9] max-w-full overflow-hidden">
                <SoftlanBrand subtitle="Relatórios Mensais" compact />
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onToggleExpanded(true)}
              aria-label="Abrir menu lateral"
              className="w-10 h-10 rounded-2xl border flex items-center justify-center theme-text-muted hover:text-[var(--accent)] hover:bg-[var(--bg-hover)] transition cursor-pointer"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <SidebarToggleGlyph className="w-4 h-4" />
            </button>
          )}

          {isExpanded && (
            <button
              type="button"
              onClick={() => (isMobile ? onCloseMobile() : onToggleExpanded(false))}
              aria-label="Recolher menu lateral"
              className="w-8 h-8 rounded-xl border flex items-center justify-center theme-text-muted hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition cursor-pointer shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {isMobile ? <X className="w-4 h-4" /> : <SidebarToggleGlyph className="w-4 h-4" />}
            </button>
          )}
        </div>

        <nav
          data-lenis-prevent
          aria-label="Menu principal"
          className="sidebar-nav-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-1 pr-0.5"
        >
          {primaryNavTabs.map((item) => {
            const IconComp = item.icon;
            const isActive = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-label={item.label}
                className={`group relative w-full shrink-0 ${
                  isExpanded ? "px-3.5 py-2.5 justify-between" : "h-11 justify-center"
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
                  {isExpanded && <span className="truncate">{item.label}</span>}
                </div>

                {isExpanded && typeof item.badge === "number" && item.badge > 0 && (
                  <span
                    className={`min-w-[22px] h-[22px] px-1.5 rounded-full text-[10px] font-mono font-bold flex items-center justify-center tabular-nums-strict shrink-0 ${
                      isActive ? "bg-black/25 text-white" : "theme-pill theme-accent-text"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}

                {!isExpanded && typeof item.badge === "number" && item.badge > 0 && (
                  <span className="absolute top-1 right-1.5 w-2 h-2 rounded-full bg-[var(--accent)]" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="shrink-0 space-y-3 pt-2">
        {isExpanded ? (
          <div
            className="p-3.5 rounded-2xl border theme-pill relative"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="text-[11px] theme-text-muted font-medium">Resumo da conta</div>
            <div className="text-xl font-black tabular-nums-strict mt-0.5">
              {clientsCount}{" "}
              <span className="text-xs font-semibold theme-text-muted">clientes ativos</span>
            </div>
            <div className="text-[10px] font-mono theme-text-muted mt-1 tabular-nums-strict">
              {historyCount} PDFs • Mês {referenceMonth}
            </div>

            {!isMobile && (
              <button
                type="button"
                onClick={() => onToggleExpanded(false)}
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
                onClick={() => onToggleExpanded(true)}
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
          ref={userMenuRef}
          className="relative pt-2.5 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div
            className={`flex items-center ${
              isExpanded ? "justify-between px-1" : "justify-center"
            } gap-2.5`}
          >
            <button
              type="button"
              onClick={() => setUserMenuOpen((prev) => !prev)}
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

              {isExpanded && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold truncate group-hover:text-[var(--accent)] transition">
                    {user.name}
                  </div>
                  <div className="text-[10px] font-mono theme-text-muted truncate">{user.sub}</div>
                </div>
              )}
            </button>

            {isExpanded && (
              <button
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                aria-label="Menu do usuário"
                className="w-8 h-8 rounded-full flex items-center justify-center theme-text-muted hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition cursor-pointer shrink-0"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            )}
          </div>

          <AnimatePresence>
            {userMenuOpen && (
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
                  isExpanded
                    ? "left-0 right-0 bottom-[calc(100%+8px)]"
                    : "left-[calc(100%+12px)] bottom-0 w-56"
                } rounded-2xl border shadow-2xl p-2 space-y-1 z-50`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    if (isMobile) onCloseMobile();
                    onOpenPreferences();
                  }}
                  className="ui-btn ui-btn-sm ui-btn-menu theme-nav-inactive"
                >
                  <SlidersHorizontal className="w-4 h-4 theme-accent-text shrink-0" />
                  Preferências visuais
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
    </div>
  );

  return (
    <>
      <aside
        aria-label="Menu lateral"
        style={{ width: expanded ? 292 : 84 }}
        className="push-sidebar-shell hidden md:block shrink-0 relative z-30 pl-3 py-3"
      >
        <div className="sticky top-3 h-[calc(100svh-1.5rem)]">{renderContent(expanded, false)}</div>
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(event) => {
              if (event.target === event.currentTarget) onCloseMobile();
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
              {renderContent(true, true)}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}