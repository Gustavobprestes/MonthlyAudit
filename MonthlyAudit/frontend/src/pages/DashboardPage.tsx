import { useCallback, useEffect, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { AnimatePresence, motion } from "framer-motion";
import "../styles/interactions.css";
import { ClientMappingModal } from "../components/ClientMappingModal";
import { ConfirmModal } from "../components/ConfirmModal";
import { HeroShaderCanvas } from "../components/HeroShaderCanvas";
import { LiquidGlassDefs } from "../components/LiquidGlassDefs";
import { ToastStack } from "../components/ToastStack";
import { AdminTab } from "../features/dashboard/components/AdminTab";
import { AuditStudioTab } from "../features/dashboard/components/AuditStudioTab";
import { ClientAccountsTab } from "../features/dashboard/components/ClientAccountsTab";
import { DashboardHeader } from "../features/dashboard/components/DashboardHeader";
import { DashboardSidebar } from "../features/dashboard/components/DashboardSidebar";
import { EcosystemsTab } from "../features/dashboard/components/EcosystemsTab";
import { HistoryTab } from "../features/dashboard/components/HistoryTab";
import { HomeQuickModules } from "../features/dashboard/components/HomeQuickModules";
import { HomeTab } from "../features/dashboard/components/HomeTab";
import { PdfCustomizationTab } from "../features/dashboard/components/PdfCustomizationTab";
import { SchedulesTab } from "../features/dashboard/components/SchedulesTab";
import { WhatsAppTab } from "../features/dashboard/components/WhatsAppTab";
import { THEMES } from "../features/dashboard/constants";
import { useDashboardData } from "../features/dashboard/hooks/useDashboardData";
import { pageTransitionVariants } from "../lib/motion";
import type { AppTheme, ClientMapping, DashboardTabKey, UserProfile } from "../types/audit";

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
  const [interactiveBg, setInteractiveBg] = useState<boolean>(
    () => localStorage.getItem("softlan_interactive_bg") !== "off"
  );
  const [sidebarExpanded, setSidebarExpanded] = useState<boolean>(
    () => localStorage.getItem("softlan_sidebar_push") !== "collapsed"
  );
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [tab, setTab] = useState<DashboardTabKey>("home");
  const [scheduleTargetClientId, setScheduleTargetClientId] = useState<string | null>(null);
  const [accountTargetClient, setAccountTargetClient] = useState<ClientMapping | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientMapping | null>(null);

  const navigateTo = useCallback((target: DashboardTabKey) => {
    setTab(target);
    setMobileSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const data = useDashboardData({ isAdmin, onSwitchTab: setTab });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("softlan_theme", theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("softlan_interactive_bg", interactiveBg ? "on" : "off");
  }, [interactiveBg]);

  useEffect(() => {
    localStorage.setItem("softlan_sidebar_push", sidebarExpanded ? "expanded" : "collapsed");
    const timer = window.setTimeout(() => ScrollTrigger.refresh(), 360);
    return () => window.clearTimeout(timer);
  }, [sidebarExpanded]);

  useEffect(() => {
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
    });
    return () => mm.revert();
  }, [tab]);

  return (
    <div className="relative min-h-[100svh] w-full flex overflow-x-clip">
      {(data.collecting || data.exporting) && (
        <div
          className="route-progress-bar"
          role="progressbar"
          aria-label={data.collecting ? "Buscando dados das integrações" : "Gerando relatório PDF"}
        />
      )}

      <HeroShaderCanvas
        theme={theme}
        isLoading={data.collecting || data.exporting}
        interactive={interactiveBg}
      />
      <LiquidGlassDefs active={theme === "liquid-glass"} />
      <div className="gsap-scroll-progress" aria-hidden="true" />
      <ToastStack toasts={data.toasts} onDismiss={data.dismissToast} />

      <DashboardSidebar
        user={user}
        isAdmin={isAdmin}
        tab={tab}
        expanded={sidebarExpanded}
        mobileOpen={mobileSidebarOpen}
        clientsCount={data.clients.length}
        accountsCount={data.clientAccounts.length}
        historyCount={data.history.length}
        referenceMonth={data.referenceMonth}
        onToggleExpanded={setSidebarExpanded}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onNavigate={navigateTo}
        onLogout={onLogout}
      />

      <div className="flex-1 min-w-0 flex flex-col justify-between relative z-10 min-h-[100svh]">
        <div className="w-full">
          <DashboardHeader
            user={user}
            isAdmin={isAdmin}
            theme={theme}
            interactiveBg={interactiveBg}
            clients={data.clients}
            historyCount={data.history.length}
            referenceMonth={data.referenceMonth}
            gmail={data.gmail}
            digisacStatus={data.digisacStatus}
            onThemeChange={setTheme}
            onInteractiveBgChange={setInteractiveBg}
            onNavigate={navigateTo}
            onSelectClientForAudit={(clientId) => {
              data.setSelectedClientId(clientId);
              navigateTo("audit");
            }}
            onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
            onLogout={onLogout}
          />

          <main className="w-full px-[var(--gutter-inline)] py-5">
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
                    clientsCount={data.clients.length}
                    historyCount={data.history.length}
                    templatesCount={data.templates.length}
                    isAdmin={isAdmin}
                    onNavigate={navigateTo}
                  />
                  <HomeQuickModules
                    isAdmin={isAdmin}
                    clientsCount={data.clients.length}
                    accountsCount={data.clientAccounts.length}
                    templatesCount={data.templates.length}
                    letterheadsCount={data.letterheads.length}
                    digisacStatus={data.digisacStatus}
                    onNavigate={navigateTo}
                  />
                </motion.div>
              )}

              {tab === "audit" && (
                <AuditStudioTab
                  clients={data.clients}
                  clientAccounts={data.clientAccounts}
                  templates={data.templates}
                  letterheads={data.letterheads}
                  isAdmin={isAdmin}
                  selectedClientId={data.selectedClientId}
                  referenceMonth={data.referenceMonth}
                  auditData={data.auditData}
                  collecting={data.collecting}
                  collectError={data.collectError}
                  exporting={data.exporting}
                  onSelectClientId={data.setSelectedClientId}
                  onChangeReferenceMonth={data.setReferenceMonth}
                  onChangeAuditData={data.setAuditData}
                  onCollect={data.handleCollect}
                  onExportPdf={data.handleExportPdf}
                  onNavigate={navigateTo}
                  onScheduleForClient={(clientId) => {
                    setScheduleTargetClientId(clientId);
                    navigateTo("schedules");
                  }}
                  onNotify={data.notify}
                />
              )}

              {tab === "whatsapp" && (
                <WhatsAppTab
                  clients={data.enrichedClientsWithHolders}
                  history={data.mappedHistoryItemsForWhatsapp}
                  reportTemplates={data.templates}
                  letterheads={data.letterheads}
                  whatsappTemplates={data.whatsappTemplates}
                  digisacStatus={data.digisacStatus}
                  onRefreshDigisac={data.refreshDigisacAndWhatsappTemplates}
                  onNavigateTab={(t) =>
                    navigateTo(t === "pdf-customization" ? "pdf-studio" : (t as DashboardTabKey))
                  }
                  onToast={(type, message) => data.notify(message, type)}
                />
              )}

              {tab === "schedules" && (
                <SchedulesTab
                  clients={data.clients}
                  clientAccounts={data.clientAccounts}
                  templates={data.templates}
                  letterheads={data.letterheads}
                  whatsappTemplates={data.whatsappTemplates}
                  gmail={data.gmail}
                  digisacStatus={data.digisacStatus}
                  preselectedClientId={scheduleTargetClientId}
                  onClearPreselectedClient={() => setScheduleTargetClientId(null)}
                  onOpenGmailSettings={() => navigateTo("admin")}
                  onNotify={data.notify}
                  onBusyChange={data.setExporting}
                />
              )}

              {tab === "history" && (
                <HistoryTab
                  history={data.history}
                  clients={data.clients}
                  clientAccounts={data.clientAccounts}
                  whatsappTemplates={data.whatsappTemplates}
                  digisacStatus={data.digisacStatus}
                  isAdmin={isAdmin}
                  defaultMonth={data.referenceMonth}
                  onDeleteHistory={data.handleDeleteHistory}
                  onNotify={data.notify}
                />
              )}

              {tab === "ecosystems" && isAdmin && (
                <EcosystemsTab
                  clients={data.clients}
                  clientAccounts={data.clientAccounts}
                  templates={data.templates}
                  whatsappTemplates={data.whatsappTemplates}
                  digisacStatus={data.digisacStatus}
                  defaultMonth={data.referenceMonth}
                  onOpenAudit={(clientId) => {
                    data.setSelectedClientId(clientId);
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
                  onDeleteClient={data.handleDeleteEcosystem}
                  onNotify={data.notify}
                />
              )}

              {tab === "accounts" && isAdmin && (
                <ClientAccountsTab
                  clients={data.clients}
                  clientAccounts={data.clientAccounts}
                  preselectedClient={accountTargetClient}
                  onClearPreselectedClient={() => setAccountTargetClient(null)}
                  onAccountSaved={data.handleAccountSaved}
                  onDeleteAccount={data.handleDeleteAccount}
                  onSendToAccount={(clientId) => {
                    setScheduleTargetClientId(clientId);
                    navigateTo("schedules");
                  }}
                  onNotify={data.notify}
                />
              )}

              {tab === "pdf-studio" && isAdmin && (
                <PdfCustomizationTab
                  templates={data.templates}
                  letterheads={data.letterheads}
                  whatsappTemplates={data.whatsappTemplates}
                  onRefreshWhatsappTemplates={data.refreshDigisacAndWhatsappTemplates}
                  onCreateTemplate={data.handleCreateTemplate}
                  onUpdateTemplate={data.handleUpdateTemplate}
                  onDeleteTemplate={data.handleDeleteTemplate}
                  onCreateLetterhead={data.handleCreateLetterhead}
                  onDeleteLetterhead={data.handleDeleteLetterhead}
                  onNotify={data.notify}
                />
              )}

              {tab === "admin" && (
                <AdminTab
                  user={user}
                  isAdmin={isAdmin}
                  gmail={data.gmail}
                  managedUsers={data.managedUsers}
                  onConnectGmail={data.handleConnectGmail}
                  onDisconnectGmail={data.handleDisconnectGmail}
                  onSaveSignature={data.handleSaveSignature}
                  onDeleteSignature={data.handleDeleteSignature}
                  onRoleToggle={data.handleRoleToggle}
                  onRefreshDigisac={data.refreshDigisacAndWhatsappTemplates}
                  onNotify={data.notify}
                />
              )}
            </AnimatePresence>
          </main>
        </div>

        <footer className="w-full px-[var(--gutter-inline)] pb-5 pt-2">
          <div className="squircle-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono theme-text-muted">
            <span>© 2026 Gustavo Prestes • Todos os direitos reservados.</span>
            <span>Softlan TI • Relatórios Mensais</span>
          </div>
        </footer>
      </div>

      {isAdmin && (
        <ClientMappingModal
          open={modalOpen}
          editingClient={editingClient}
          clientAccounts={data.clientAccounts}
          onClose={() => {
            setModalOpen(false);
            setEditingClient(null);
          }}
          onSaved={(savedClient) => data.handleClientSaved(savedClient, Boolean(editingClient))}
        />
      )}

      <ConfirmModal
        open={Boolean(data.confirmDialog)}
        title={data.confirmDialog?.title || ""}
        message={data.confirmDialog?.message || ""}
        confirmLabel={data.confirmDialog?.confirmLabel}
        tone={data.confirmDialog?.tone || "danger"}
        busy={data.confirmBusy}
        onClose={data.closeConfirmDialog}
        onConfirm={data.executeConfirmDialog}
      />
    </div>
  );
}