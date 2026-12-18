export const CURRENT_LGPD_TERMS_VERSION = "2026.1-LGPD";

export interface LgpdSummaryItem {
  label: string;
  value: string;
}

export interface LgpdLegalBasisItem {
  id: string;
  audience: string;
  purpose: string;
  legalBasis: string;
  collectedData: string;
  retention: string;
}

export interface LgpdOperatorItem {
  name: string;
  role: string;
  securityControl: string;
}

export interface LgpdPolicySection {
  id: string;
  number: string;
  title: string;
  paragraphs: string[];
}

export const LGPD_PRIVACY_CONTENT = {
  version: CURRENT_LGPD_TERMS_VERSION,
  lastUpdated: "16/12/2026",
  title: "Aviso de Privacidade e Governança de Dados",
  subtitle:
    "Política de transparência, bases legais e salvaguardas técnicas do Portal de Auditoria Mensal da Softlan TI (Lei nº 13.709/2018).",
  controller: {
    name: "Softlan TI — Engenharia, Infraestrutura e Segurança",
    dpoEmail: "dpo@softdpo.com.br",
    summary:
      "A Softlan TI atua como Controladora quanto aos dados cadastrais e de acesso de seus próprios analistas e administradores (@softlanti.com.br), e como Operadora quanto aos dados técnicos e cadastrais das serventias extrajudiciais e empresas clientes tratados para emissão e entrega dos relatórios mensais.",
  },
  quickSummary: [
    {
      label: "Papel no Tratamento",
      value:
        "Controladora dos dados internos da equipe Softlan TI e Operadora dos dados técnicos/cadastrais dos clientes.",
    },
    {
      label: "Dados Tratados",
      value:
        "Identificação corporativa SSO, dados cadastrais de titulares/serventias (CNS, CNPJ/CPF, contatos) e telemetria técnica de TI.",
    },
    {
      label: "Compartilhamento",
      value:
        "Restrito a operadores essenciais (Google Workspace, Digisac, GLPI, Bitdefender e Zabbix/B2). Sem venda ou uso publicitário.",
    },
    {
      label: "Retenção e Canal DPO",
      value:
        "Retenção padrão de 24 meses (ou prazo contratual). Atendimento ao titular via dpo@softdpo.com.br.",
    },
  ] as LgpdSummaryItem[],
  legalBases: [
    {
      id: "employees",
      audience: "Analistas e Administradores (@softlanti.com.br)",
      purpose:
        "Autenticação corporativa, controle de permissões (RBAC), emissão de laudos e rastreabilidade de auditoria.",
      legalBasis:
        "Execução de contrato de trabalho, obrigação legal de segurança e legítimo interesse (Art. 7º, II, V e IX).",
      collectedData:
        "Nome completo, e-mail institucional, foto de perfil Google, logs de auditoria e token OAuth2 cifrado do Gmail.",
      retention: "Durante o vínculo ativo + prazo legal de auditoria (24 meses).",
    },
    {
      id: "clients",
      audience: "Titulares de Serventias e Contatos de Clientes",
      purpose:
        "Geração de relatórios técnicos mensais, conformidade normativa CNJ e entrega via e-mail ou WhatsApp.",
      legalBasis:
        "Execução de contrato de prestação de serviços de TI e procedimentos preliminares (Art. 7º, V).",
      collectedData:
        "Nome do titular, razão social, CNPJ/CPF, código CNS, classe/atribuição, endereço, e-mails e WhatsApps oficiais.",
      retention: "24 meses (ou conforme vigência contratual estabelecida).",
    },
    {
      id: "telemetry",
      audience: "Ativos Computacionais e Infraestrutura Gerenciada",
      purpose:
        "Inventário de hardware, monitoramento de proteção EDR, disponibilidade de backups e atendimento de suporte.",
      legalBasis:
        "Execução contratual e proteção da segurança da informação (Art. 7º, V e IX).",
      collectedData:
        "Hostname, endereço IP interno, especificações de CPU/RAM, status Bitdefender, rotinas Zabbix e chamados GLPI.",
      retention: "24 meses em snapshots históricos imutáveis.",
    },
  ] as LgpdLegalBasisItem[],
  operators: [
    {
      name: "Google Workspace (SSO & Gmail API)",
      role: "Autenticação corporativa restrita ao domínio @softlanti.com.br e envio de relatórios PDF autorizados pelo analista.",
      securityControl:
        "Escopo mínimo gmail.send, refresh_token criptografado em repouso (Fernet AES+HMAC) e validação ativa de revogação.",
    },
    {
      name: "Digisac (Mensageria Corporativa WhatsApp)",
      role: "Entrega automatizada ou manual de laudos PDF para contatos cadastrados sem abrir chamados na fila de atendimento.",
      securityControl:
        "Bearer Token armazenado cifrado no banco de dados e registro auditável de cada disparo realizado.",
    },
    {
      name: "GLPI, Bitdefender GravityZone e Zabbix / Backblaze B2",
      role: "Fontes técnicas de telemetria de chamados, inventário, proteção antimalware e cópias de segurança.",
      securityControl:
        "Comunicação via TLS/HTTPS com isolamento de falhas, timeout estrito e leitura restrita ao escopo do cliente.",
    },
  ] as LgpdOperatorItem[],
  securitySafeguards: [
    "Sessão autenticada via cookie HttpOnly (softlan_session) com SameSite=Lax, sem exposição de JWT em localStorage.",
    "Criptografia simétrica autenticada (Fernet) para credenciais e tokens de integração armazenados no PostgreSQL.",
    "Trilha de auditoria persistente (security_audit_logs) com sanitização automática que bloqueia a gravação de senhas, tokens e contatos brutos.",
    "Selo criptográfico SHA-256 calculado sobre cada arquivo PDF gerado para comprovar integridade e autoria.",
  ],
  holderRights: [
    "Confirmação da existência de tratamento e acesso facilitado aos dados cadastrais (Art. 18, I e II).",
    "Correção de dados incompletos, inexatos ou desatualizados diretamente no cadastro de titulares (Art. 18, III).",
    "Portabilidade estruturada em formato JSON e anonimização irreversível quando encerrada a finalidade contratual (Art. 18, IV, V e VI).",
  ],
  cookiesNotice: {
    title: "Política de Cookies e Armazenamento Local",
    body: "Utilizamos exclusivamente o cookie essencial 'softlan_session' (HttpOnly) para manter sua sessão autenticada e preferências locais de interface (tema visual e efeitos gráficos). Não utilizamos cookies de rastreamento, publicidade ou perfilamento comportamental.",
  },
  retentionPolicy: {
    title: "Retenção, Arquivamento e Descarte Seguro",
    body: "Os relatórios gerados, snapshots técnicos e registros de disparo são retidos pelo prazo padrão de 24 meses (ou conforme cláusula contratual vigente). Após o término da finalidade, os dados passam por rotina administrativa de anonimização ou expurgo definitivo (Art. 15 e 16 da LGPD).",
  },
  internalTermsChecklist: [
    "Comprometo-me a utilizar os dados cadastrais e técnicos acessados neste portal exclusivamente para finalidades profissionais vinculadas aos contratos da Softlan TI.",
    "Reconheço que todas as emissões de PDF, reimpressões, alterações de permissões e disparos por e-mail ou WhatsApp são registrados na trilha de auditoria.",
    "Comprometo-me a manter sigilo sobre credenciais, tokens e informações pessoais de titulares, respeitando as diretrizes da Lei nº 13.709/2018 (LGPD).",
  ],
};