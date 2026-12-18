import type { AuditPayload } from "../../types/audit";

export type SectionTextKey =
  | "executive_summary"
  | "security"
  | "backups"
  | "support"
  | "plantao_obito"
  | "provimento_cnj"
  | "inventory"
  | "conclusion"
  | "compliance_term";

export interface ReportSectionDefinition {
  key: SectionTextKey;
  title: string;
  description: string;
  defaultPlaceholder: string;
  toggleFlag?:
    | "show_bitdefender"
    | "show_backups"
    | "show_glpi_tickets"
    | "show_plantao_obito"
    | "show_provimento_cnj"
    | "show_glpi_inventory";
  alwaysNumbered?: boolean;
  isSubBox?: boolean;
}

export const REPORT_SECTION_DEFINITIONS: ReportSectionDefinition[] = [
  {
    key: "executive_summary",
    title: "Objetivo e Parecer Executivo da Engenharia",
    description: "Parágrafo de abertura da Seção 1 antes do quadro de Parecer Técnico.",
    defaultPlaceholder:
      "Este laudo consolida os indicadores operacionais e de segurança apurados pela equipe da SoftlanTI no ambiente de {cliente} (CNS {cns}) durante a competência {competencia}.",
    alwaysNumbered: true,
  },
  {
    key: "security",
    title: "Auditoria de Segurança e Proteção de Estações",
    description: "Texto introdutório da seção de antivírus Bitdefender GravityZone EDR.",
    defaultPlaceholder:
      "Durante a competência {competencia}, foram monitoradas {estacoes_protegidas} estações em {cliente}, mantendo índice de integridade de {indice_seguranca} e {ameacas_bloqueadas} bloqueio(s) registrado(s).",
    toggleFlag: "show_bitdefender",
  },
  {
    key: "backups",
    title: "Auditoria de Backups, Rodízio de HDs e Armazenamento",
    description: "Texto introdutório exibido antes do diagnóstico B2/Zabbix e da matriz de rotinas.",
    defaultPlaceholder:
      "As rotinas de continuidade de {cliente} apresentaram SLA consolidado de {sla_backups} na competência {competencia}, com rodízio de HDs externos em status {rodizio_hd_status} ({rodizio_hd_dias} sem troca).",
    toggleFlag: "show_backups",
  },
  {
    key: "support",
    title: "Monitoramento de Suporte e Atendimentos",
    description: "Texto introdutório da seção de chamados técnicos GLPI.",
    defaultPlaceholder:
      "Na competência {competencia}, a equipe técnica registrou {chamados_abertos} solicitação(ões) e concluiu {chamados_concluidos} atendimento(s), atingindo {sla_suporte} de cumprimento de SLA.",
    toggleFlag: "show_glpi_tickets",
  },
  {
    key: "plantao_obito",
    title: "Atendimentos Críticos — Plantão do Óbito",
    description: "Texto introdutório exibido quando houver acionamentos de plantão.",
    defaultPlaceholder:
      "Registros auditáveis de acionamentos emergenciais atendidos em regime de plantão para {cliente} ({endereco}).",
    toggleFlag: "show_plantao_obito",
  },
  {
    key: "provimento_cnj",
    title: "Adequação ao Provimento 243/2026 CNJ",
    description: "Texto introdutório do acompanhamento normativo CNJ.",
    defaultPlaceholder:
      "Acompanhamento das entregas de conformidade normativa ({titulo_cnj}) para {cliente} (CNS {cns}), atualmente com {progresso_cnj} de evolução.",
    toggleFlag: "show_provimento_cnj",
  },
  {
    key: "inventory",
    title: "Detalhamento Técnico do Parque de Estações",
    description: "Texto introdutório do anexo técnico de hardware e status EDR.",
    defaultPlaceholder:
      "Inventário consolidado dos {total_estacoes} ativos computacionais monitorados em {cliente} ({endereco}).",
    toggleFlag: "show_glpi_inventory",
  },
  {
    key: "conclusion",
    title: "Conclusão e Declaração de Conformidade",
    description: "Parágrafo principal de encerramento do laudo (ex.: Seção 6).",
    defaultPlaceholder:
      "Com base nas evidências técnicas coletadas durante a competência {competencia}, atesta-se o acompanhamento contínuo da infraestrutura de TI de {cliente} (CNS {cns}, {endereco}) pela SoftlanTI, em conformidade com a LGPD (Lei nº 13.709/2018).",
    alwaysNumbered: true,
  },
  {
    key: "compliance_term",
    title: "Quadro: Termo de Conformidade Técnica",
    description: "Texto interno da caixa de certificação e assinatura técnica final.",
    defaultPlaceholder:
      "A SoftlanTI certifica que os indicadores apresentados no relatório {codigo_relatorio} referente a {cliente} ({razao_social} — {documento}) foram consolidados a partir das ferramentas oficiais de monitoramento.",
    isSubBox: true,
  },
];

export interface PlaceholderGroup {
  group: string;
  items: { token: string; label: string }[];
}

export const REPORT_PLACEHOLDER_GROUPS: PlaceholderGroup[] = [
  {
    group: "Cadastro & Titular",
    items: [
      { token: "{cliente}", label: "Nome do cliente / serventia" },
      { token: "{titular}", label: "Nome do titular / responsável" },
      { token: "{razao_social}", label: "Razão social" },
      { token: "{cns}", label: "Código CNS" },
      { token: "{documento}", label: "CNPJ ou CPF" },
      { token: "{classe}", label: "Classe da serventia" },
      { token: "{atribuicao}", label: "Atribuição / especialidade" },
      { token: "{endereco}", label: "Endereço completo" },
      { token: "{emails}", label: "E-mails cadastrados" },
      { token: "{whatsapps}", label: "WhatsApps cadastrados" },
    ],
  },
  {
    group: "Documento & Emissão",
    items: [
      { token: "{competencia}", label: "Mês/Ano (AAAA-MM)" },
      { token: "{codigo_relatorio}", label: "Código AUD-AAAAMM-ID" },
      { token: "{data_emissao}", label: "Data e hora BRT" },
      { token: "{responsavel_tecnico}", label: "Analista emissor" },
      { token: "{hash}", label: "Selo SHA-256" },
    ],
  },
  {
    group: "Indicadores Coletados",
    items: [
      { token: "{total_estacoes}", label: "Total de máquinas" },
      { token: "{estacoes_protegidas}", label: "Licenças EDR (uso/total)" },
      { token: "{indice_seguranca}", label: "Saúde EDR (%)" },
      { token: "{ameacas_bloqueadas}", label: "Ameaças bloqueadas" },
      { token: "{vigencia_antivirus}", label: "Validade licença EDR" },
      { token: "{sla_backups}", label: "SLA consolidado B2/Zabbix (%)" },
      { token: "{rodizio_hd_status}", label: "Status do rodízio de HD externo" },
      { token: "{rodizio_hd_dias}", label: "Dias sem troca do HD externo" },
      { token: "{resumo_b2}", label: "Diagnóstico Auditoria B2 - Resumo" },
      { token: "{chamados_abertos}", label: "Chamados abertos" },
      { token: "{chamados_concluidos}", label: "Chamados concluídos" },
      { token: "{sla_suporte}", label: "SLA suporte (%)" },
      { token: "{progresso_cnj}", label: "Progresso CNJ (%)" },
      { token: "{titulo_cnj}", label: "Título projeto CNJ" },
    ],
  },
];

export function computeSectionNumbers(flags: {
  hasExecutiveSection: boolean;
  show_bitdefender: boolean;
  show_backups: boolean;
  show_glpi_tickets: boolean;
  show_plantao_obito: boolean;
  show_provimento_cnj: boolean;
  show_glpi_inventory: boolean;
}): Partial<Record<SectionTextKey, number>> {
  const nums: Partial<Record<SectionTextKey, number>> = {};
  let current = 0;

  if (flags.hasExecutiveSection) {
    current += 1;
    nums.executive_summary = current;
  }
  if (flags.show_bitdefender) {
    current += 1;
    nums.security = current;
  }
  if (flags.show_backups) {
    current += 1;
    nums.backups = current;
  }
  if (flags.show_glpi_tickets) {
    current += 1;
    nums.support = current;
  }
  if (flags.show_plantao_obito) {
    current += 1;
    nums.plantao_obito = current;
  }
  if (flags.show_provimento_cnj) {
    current += 1;
    nums.provimento_cnj = current;
  }
  if (flags.show_glpi_inventory) {
    current += 1;
    nums.inventory = current;
  }

  current += 1;
  nums.conclusion = current;
  return nums;
}

export function computeAuditSectionNumbers(
  auditData: AuditPayload | null
): Partial<Record<SectionTextKey, number>> {
  if (!auditData) return {};
  return computeSectionNumbers({
    hasExecutiveSection: Boolean(
      auditData.executive_summary || auditData.section_texts?.executive_summary
    ),
    show_bitdefender: Boolean(auditData.show_bitdefender && auditData.bitdefender_summary),
    show_backups: Boolean(auditData.show_backups && auditData.backup_summary),
    show_glpi_tickets: Boolean(auditData.show_glpi_tickets && auditData.glpi_summary),
    show_plantao_obito: Boolean(
      auditData.show_plantao_obito && (auditData.plantao_obito?.length ?? 0) > 0
    ),
    show_provimento_cnj: Boolean(
      auditData.show_provimento_cnj && auditData.provimento_cnj?.has_project
    ),
    show_glpi_inventory: Boolean(
      auditData.show_glpi_inventory && (auditData.unified_assets?.length ?? 0) > 0
    ),
  });
}

export function appendPlaceholder(currentValue: string, token: string): string {
  if (!currentValue) return token;
  const needsSpace = !currentValue.endsWith(" ") && !currentValue.endsWith("\n");
  return `${currentValue}${needsSpace ? " " : ""}${token}`;
}