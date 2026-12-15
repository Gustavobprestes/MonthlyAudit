import React, { useCallback, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  Database,
  FileText,
  History,
  Send,
  ShieldCheck,
} from "lucide-react";
import { WhatsAppIcon } from "../../../../components/SoftlanSystemIcons";
import { SOFTLAN_EASE } from "../../../../lib/motion";
import type { DashboardTabKey } from "../../../../types/audit";

interface ServerCorridorTourProps {
  userName: string;
  clientsCount: number;
  historyCount: number;
  templatesCount: number;
  isAdmin: boolean;
  interactiveBg: boolean;
  onNavigate: (target: DashboardTabKey) => void;
}

interface WorkflowStepSpec {
  id: "coleta" | "pdf" | "envio";
  number: string;
  shortLabel: string;
  title: string;
  description: string;
  items: ReadonlyArray<{
    label: string;
    detail: string;
  }>;
  ctaLabel: string;
  targetTab: DashboardTabKey;
}

const WORKFLOW_STEPS: readonly WorkflowStepSpec[] = [
  {
    id: "coleta",
    number: "1",
    shortLabel: "Buscar dados",
    title: "Reúna os dados do cliente em segundos",
    description:
      "O portal consulta chamados, inventário, antivírus e backups automaticamente sem planilhas manuais.",
    items: [
      { label: "GLPI", detail: "Chamados resolvidos, inventário e itens CNJ" },
      { label: "Bitdefender", detail: "Licenças em uso e proteção das máquinas" },
      { label: "Zabbix e Backblaze B2", detail: "Uso de discos e calendário diário de backups" },
    ],
    ctaLabel: "Abrir estúdio",
    targetTab: "audit",
  },
  {
    id: "pdf",
    number: "2",
    shortLabel: "Gerar PDF",
    title: "Monte o relatório A4 com selo SHA-256",
    description:
      "Escolha quais blocos entram no documento e salve uma cópia assinada no histórico para 2ª via.",
    items: [
      { label: "Sumário automático", detail: "Numeração ajustada conforme as seções ativas" },
      { label: "Papel timbrado", detail: "Layout oficial pronto para cartórios e empresas" },
      { label: "Selo SHA-256", detail: "Prova de integridade gravada no histórico" },
    ],
    ctaLabel: "Ver histórico",
    targetTab: "history",
  },
  {
    id: "envio",
    number: "3",
    shortLabel: "Enviar ao cliente",
    title: "Entregue por Gmail ou WhatsApp",
    description:
      "Envie na hora ou programe o dia do mês para os relatórios saírem no piloto automático.",
    items: [
      { label: "WhatsApp", detail: "PDF entregue direto ao titular sem abrir fila no suporte" },
      { label: "Gmail corporativo", detail: "Envio autenticado com sua assinatura visual" },
      { label: "Agendamentos", detail: "Rotina mensal automática no dia escolhido" },
    ],
    ctaLabel: "Abrir WhatsApp",
    targetTab: "whatsapp",
  },
];

const QUICK_WORKFLOWS = [
  {
    step: "01",
    title: "Clientes e titulares",
    description: "Cadastre os dados de cada empresa ou cartório uma única vez.",
    cta: "Gerenciar clientes",
    target: "ecosystems" as DashboardTabKey,
    Icon: Database,
  },
  {
    step: "02",
    title: "Agendamentos mensais",
    description: "Escolha o dia do mês e os canais para enviar automaticamente.",
    cta: "Configurar envios",
    target: "schedules" as DashboardTabKey,
    Icon: CalendarClock,
  },
  {
    step: "03",
    title: "Entrega por WhatsApp",
    description: "Envie um relatório avulso ou dispare em sequência para vários clientes.",
    cta: "Abrir WhatsApp",
    target: "whatsapp" as DashboardTabKey,
    Icon: Send,
  },
] as const;

export const ServerCorridorTour: React.FC<ServerCorridorTourProps> = ({
  userName,
  clientsCount,
  historyCount,
  templatesCount,
  isAdmin,
  interactiveBg,
  onNavigate,
}) => {
  const [activeStepIdx, setActiveStepIdx] = useState(0);

  // Lei de Postel: aceita nome ausente ou com espaços extras sem quebrar a saudação
  const firstName = (userName || "").trim().split(/\s+/)[0] || "Olá";
  const currentStep = WORKFLOW_STEPS[activeStepIdx];

  const handleNavigateSafe = useCallback(
    (target: DashboardTabKey) => {
      if (
        !isAdmin &&
        (target === "ecosystems" || target === "accounts" || target === "pdf-studio")
      ) {
        onNavigate("audit");
        return;
      }
      onNavigate(target);
    },
    [isAdmin, onNavigate]
  );

  // Gradiente de meta: calcula prontidão real do fechamento mensal (0 a 3)
  const readinessItems = useMemo(
    () => [
      {
        id: "clients",
        label: "Clientes cadastrados",
        done: clientsCount > 0,
        target: "ecosystems" as DashboardTabKey,
      },
      {
        id: "templates",
        label: "Modelos de PDF prontos",
        done: templatesCount > 0,
        target: "pdf-studio" as DashboardTabKey,
      },
      {
        id: "history",
        label: "Relatórios emitidos",
        done: historyCount > 0,
        target: "audit" as DashboardTabKey,
      },
    ],
    [clientsCount, templatesCount, historyCount]
  );

  const completedGoals = readinessItems.filter((item) => item.done).length;
  const readinessPercent = Math.round((completedGoals / readinessItems.length) * 100);
  const nextPendingItem = readinessItems.find((item) => !item.done);

  return (
    <section aria-label="Resumo inicial da plataforma" className="space-y-6 w-full">
      {/* 1. DOBRA PRINCIPAL (REGIÃO COMUM + PROXIMIDADE + LEI DE FITTS + VON RESTORFF) */}
      <div className="squircle-card p-6 sm:p-9 lg:p-11">
        <div className="grid lg:grid-cols-12 gap-8 xl:gap-12 items-start">
          {/* Coluna esquerda (7 cols): Saudação, 1 CTA principal + 3 atalhos Pareto + métricas */}
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 text-xs font-mono theme-accent-text font-semibold">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Softlan TI • Relatórios mensais</span>
              </div>

              <h1 className="text-[clamp(2rem,1.35rem+2.2vw,3.2rem)] font-black tracking-tight leading-[1.08] theme-text-primary">
                Feche o mês de TI{" "}
                <span className="block theme-accent-text">em um único PDF assinado.</span>
              </h1>

              <p className="text-sm sm:text-base theme-text-muted leading-relaxed max-w-[54ch]">
                Olá, <strong className="theme-text-primary">{firstName}</strong>. Busque os dados
                do GLPI, Bitdefender, Zabbix e Backblaze B2 e envie o relatório por Gmail ou
                WhatsApp sem planilhas.
              </p>
            </div>

            {/* Posição serial + Lei de Hick + Lei de Fitts: 1 CTA de destaque e 3 atalhos essenciais */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() =>
                  clientsCount === 0 ? handleNavigateSafe("ecosystems") : onNavigate("audit")
                }
                className="ui-btn theme-accent-bg min-h-[48px] px-5 shadow-lg"
              >
                <FileText className="w-4 h-4 shrink-0" />
                <span>{clientsCount === 0 ? "Cadastrar primeiro cliente" : "Gerar relatório"}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate("whatsapp")}
                className="ui-btn ui-btn-secondary min-h-[44px]"
              >
                <WhatsAppIcon size={15} className="text-emerald-500 shrink-0" />
                <span>WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate("schedules")}
                className="ui-btn ui-btn-secondary min-h-[44px]"
              >
                <CalendarClock className="w-4 h-4 theme-accent-text shrink-0" />
                <span>Agendamentos</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate("history")}
                className="ui-btn ui-btn-secondary min-h-[44px]"
              >
                <History className="w-4 h-4 theme-text-muted shrink-0" />
                <span>Histórico ({historyCount})</span>
              </button>
            </div>

            {/* Lei de Miller (3 indicadores) + Gradiente de meta (barra de prontidão) */}
            <div
              className="pt-5 border-t space-y-4"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="grid grid-cols-3 gap-3 max-w-lg">
                <button
                  type="button"
                  onClick={() => handleNavigateSafe("ecosystems")}
                  className="p-3 rounded-2xl theme-pill text-left transition hover:opacity-90 cursor-pointer"
                >
                  <div className="text-xl sm:text-2xl font-black font-mono tabular-nums-strict theme-text-primary">
                    {clientsCount}
                  </div>
                  <div className="text-[11px] font-mono theme-text-muted mt-0.5">Clientes</div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate("history")}
                  className="p-3 rounded-2xl theme-pill text-left transition hover:opacity-90 cursor-pointer"
                >
                  <div className="text-xl sm:text-2xl font-black font-mono tabular-nums-strict theme-text-primary">
                    {historyCount}
                  </div>
                  <div className="text-[11px] font-mono theme-text-muted mt-0.5">
                    PDFs gerados
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigateSafe("pdf-studio")}
                  className="p-3 rounded-2xl theme-pill text-left transition hover:opacity-90 cursor-pointer"
                >
                  <div className="text-xl sm:text-2xl font-black font-mono tabular-nums-strict theme-text-primary">
                    {templatesCount}
                  </div>
                  <div className="text-[11px] font-mono theme-text-muted mt-0.5">
                    Modelos de PDF
                  </div>
                </button>
              </div>

              {/* Barra de Gradiente de Meta + Fechamento */}
              <div className="max-w-lg space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold theme-text-primary">
                    Prontidão do fechamento mensal
                  </span>
                  <span className="font-mono theme-accent-text font-semibold tabular-nums-strict">
                    {completedGoals} de {readinessItems.length} prontos ({readinessPercent}%)
                  </span>
                </div>

                <div
                  className="h-2 w-full rounded-full overflow-hidden"
                  style={{ backgroundColor: "var(--border-subtle)" }}
                  role="progressbar"
                  aria-valuenow={readinessPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Prontidão do fechamento mensal"
                >
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${readinessPercent}%`,
                      backgroundColor: "var(--accent)",
                    }}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] theme-text-muted">
                  {readinessItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigateSafe(item.target)}
                      className="inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] transition cursor-pointer"
                    >
                      {item.done ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      ) : (
                        <Circle className="w-3.5 h-3.5 opacity-50 shrink-0" />
                      )}
                      <span>{item.label}</span>
                    </button>
                  ))}
                  {nextPendingItem && (
                    <span className="font-mono theme-accent-text">
                      Próximo passo: {nextPendingItem.label.toLowerCase()}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Coluna direita (5 cols): Fluxo contínuo 1 -> 2 -> 3 (Continuidade + Doherty < 400ms) */}
          <div
            className="lg:col-span-5 rounded-[24px] border p-5 sm:p-6 space-y-5"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "color-mix(in oklch, var(--accent) 28%, var(--border-subtle))",
            }}
          >
            {/* Linha de continuidade entre as 3 etapas */}
            <div className="space-y-3">
              <div className="text-xs font-mono theme-text-muted">Como funciona o fechamento</div>

              <div
                className="relative grid grid-cols-3 gap-2"
                role="tablist"
                aria-label="Etapas do fechamento mensal"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-4 left-8 right-8 h-px"
                  style={{ backgroundColor: "var(--border-subtle)" }}
                />

                {WORKFLOW_STEPS.map((step, idx) => {
                  const active = idx === activeStepIdx;
                  return (
                    <button
                      key={step.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveStepIdx(idx)}
                      className="relative z-10 flex flex-col items-center gap-1.5 text-center cursor-pointer group"
                    >
                      <span
                        className={`w-8 h-8 rounded-full text-xs font-mono font-bold flex items-center justify-center border transition-all duration-200 ${
                          active
                            ? "theme-accent-bg border-transparent scale-105 shadow-md"
                            : "theme-pill theme-text-muted group-hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {step.number}
                      </span>
                      <span
                        className={`text-[11px] font-semibold transition-colors ${
                          active ? "theme-text-primary" : "theme-text-muted"
                        }`}
                      >
                        {step.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Resposta rápida abaixo de 240ms (Limiar de Doherty) */}
            <AnimatePresence mode="wait">
              <motion.div
                key={currentStep.id}
                initial={{ opacity: 0, y: interactiveBg ? 8 : 0 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: interactiveBg ? -6 : 0 }}
                transition={{ duration: 0.22, ease: SOFTLAN_EASE }}
                className="space-y-4"
              >
                <div className="space-y-1">
                  <h2 className="text-base sm:text-lg font-bold tracking-tight theme-text-primary">
                    {currentStep.title}
                  </h2>
                  <p className="text-xs theme-text-muted leading-relaxed">
                    {currentStep.description}
                  </p>
                </div>

                <div className="space-y-2">
                  {currentStep.items.map((item) => (
                    <div
                      key={item.label}
                      className="p-3 rounded-xl border flex items-start gap-2.5"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold theme-text-primary">{item.label}</div>
                        <div className="text-[11px] theme-text-muted leading-snug">
                          {item.detail}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Regra do pico-fim: encerramento claro com ação direta */}
                <div
                  className="pt-3 border-t flex items-center justify-between gap-3"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-500 font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    Integridade SHA-256
                  </span>

                  <button
                    type="button"
                    onClick={() => handleNavigateSafe(currentStep.targetTab)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold theme-accent-text hover:underline cursor-pointer"
                  >
                    <span>{currentStep.ctaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* 2. TRÊS ROTINAS PRINCIPAIS (SEMELHANÇA + REGIÃO COMUM + LEI DE MILLER) */}
      <div className="grid md:grid-cols-3 gap-4">
        {QUICK_WORKFLOWS.map((card) => {
          const CardIcon = card.Icon;
          return (
            <article
              key={card.step}
              tabIndex={0}
              onClick={() => handleNavigateSafe(card.target)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleNavigateSafe(card.target);
                }
              }}
              className="squircle-card p-6 flex flex-col justify-between gap-5 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="w-10 h-10 rounded-2xl theme-pill theme-accent-text flex items-center justify-center">
                    <CardIcon className="w-5 h-5" />
                  </span>
                  <span className="text-xs font-mono theme-text-muted">{card.step}</span>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-base font-bold tracking-tight theme-text-primary">
                    {card.title}
                  </h3>
                  <p className="text-xs sm:text-sm theme-text-muted leading-relaxed">
                    {card.description}
                  </p>
                </div>
              </div>

              <div
                className="pt-3 border-t flex items-center justify-between text-xs font-bold theme-accent-text"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <span>{card.cta}</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};