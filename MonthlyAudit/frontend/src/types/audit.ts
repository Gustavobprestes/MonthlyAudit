export type AppTheme =
  | "softlan"
  | "midnight-emerald"
  | "sunset-coral"
  | "amethyst"
  | "royal-sapphire"
  | "dracula"
  | "glass"
  | "dark"
  | "light"
  | "cloud"
  | "cyberpunk";

export type DashboardTabKey =
  | "home"
  | "audit"
  | "schedules"
  | "history"
  | "ecosystems"
  | "accounts"
  | "pdf-studio"
  | "admin";

export interface UserProfile {
  sub: string;
  name: string;
  picture: string;
  role: "admin" | "user";
}

export interface ManagedUser {
  id: number;
  email: string;
  name: string;
  picture: string;
  role: "admin" | "user";
  is_env_locked: boolean;
  last_login: string | null;
}

export interface ClientAccount {
  id: number;
  registry_class: string;
  holder_name: string;
  legal_name: string | null;
  document_number: string | null;
  cns_code: string | null;
  address: string | null;
  emails: string[];
  glpi_entity_id: number | null;
  source_ticket_id: number | null;
  created_by: string | null;
  created_at: string | null;
}

export interface GlpiHolderExtraction {
  found_ticket: boolean;
  ticket_id: number | null;
  ticket_title: string;
  entity_name: string;
  registry_class: string;
  holder_name: string;
  legal_name: string;
  document_number: string;
  cns_code: string;
  address: string;
  emails: string[];
  raw_description: string;
}

export interface ClientMapping {
  id: number;
  glpi_entity_id: number;
  display_name: string;
  bitdefender_company_id: string | null;
  zabbix_host_slug: string | null;
  is_cartorio: boolean;
  client_account_id?: number | null;
}

export interface ReportTemplate {
  id: number;
  name: string;
  description?: string | null;
  show_glpi_tickets: boolean;
  show_glpi_inventory: boolean;
  show_provimento_cnj: boolean;
  show_plantao_obito?: boolean;
  show_bitdefender: boolean;
  show_backups: boolean;
  letterhead_id?: number | null;
  default_executive_summary: string;
}

export interface PdfLetterhead {
  id: number;
  name: string;
  image_data: string;
  margin_top_mm: number;
  margin_bottom_mm: number;
  hide_default_header: boolean;
  hide_default_footer: boolean;
  created_by: string;
  created_at: string;
}

export interface PlantaoObitoItem {
  ticket_id: number;
  title: string;
  status: string;
  opened_at: string;
  closed_at: string;
  technician: string;
  validation_text: string;
}

export interface UnifiedAssetRow {
  endpoint_id: string;
  hostname: string;
  ip: string;
  os: string;
  cpu: string;
  ram: string;
  gpu: string;
  has_glpi_hw?: boolean;
  antivirus: string;
  blocked_count: number;
  remediation_status: string;
  is_protected: boolean;
  protection_label: string;
}

export interface AuditPayload {
  client_mapping_id: number;
  client_name: string;
  reference_month: string;
  template_name: string;
  letterhead_id?: number | null;
  show_glpi_tickets: boolean;
  show_glpi_inventory: boolean;
  show_provimento_cnj: boolean;
  show_plantao_obito: boolean;
  show_bitdefender: boolean;
  show_backups: boolean;
  executive_summary: string;
  glpi_summary: {
    total_opened: number;
    total_resolved: number;
    sla_percent?: number;
    by_category: { category: string; count: number }[];
    recent_tickets: {
      id: number;
      title: string;
      status: string;
      category: string;
      date: string;
      sla_status?: string;
      sla_ok?: boolean;
    }[];
    inventory: {
      total_machines: number;
      by_os: { os: string; count: number }[];
      machines: {
        name: string;
        serial: string;
        otherserial?: string;
        os: string;
        cpu: string;
        ram: string;
        gpu: string;
        antivirus: string;
      }[];
    };
  };
  provimento_cnj: {
    has_project: boolean;
    ticket_id: number | null;
    project_title: string;
    progress_percent: number;
    tasks: {
      id: number;
      title: string;
      completed: boolean;
      date: string;
      completed_date?: string;
    }[];
  } | null;
  plantao_obito: PlantaoObitoItem[];
  bitdefender_summary: {
    total_endpoints: number;
    managed_endpoints: number;
    clean_endpoints: number;
    endpoints_with_issues: number;
    quarantine_items: number;
    total_blocked_events?: number;
    security_health_percent: number;
    total_seats?: number;
    used_seats?: number;
    expiration_date?: string;
    product_name?: string;
    endpoints?: {
      endpoint_id: string;
      name: string;
      ip: string;
      blocked_count: number;
      remediation_status: string;
      is_protected: boolean;
      status: string;
      threats_detail?: string;
    }[];
    threat_events?: {
      endpoint: string;
      ip: string;
      threat: string;
      target: string;
      action: string;
      date: string;
    }[];
    error?: string;
  } | null;
  backup_summary: {
    host_slug: string;
    overall_sla_percent?: number;
    active_channels: {
      key?: string;
      channel: string;
      status: string;
      is_healthy?: boolean;
      sla_30d_percent: number;
      ok_days?: number;
      total_days?: number;
      last_check: string;
      timeline?: { date: string; ok: boolean }[];
    }[];
    disk_usage: { volume: string; used_percent: number; status?: string }[];
    analyst_note: string;
    error?: string;
  } | null;
  unified_assets: UnifiedAssetRow[];
}

export interface HistoryRecord {
  id: number;
  client_mapping_id: number;
  client_name: string;
  reference_month: string;
  template_name: string;
  sha256_hash: string;
  generated_by: string;
  generated_at: string;
}

export interface GmailStatus {
  connected: boolean;
  email: string;
  connected_at: string | null;
  has_signature_card?: boolean;
  signature_card_data?: string | null;
}

export interface ScheduledEmailJob {
  include_signature_card?: boolean;
  id: number;
  owner_email: string;
  client_mapping_id: number;
  template_id: number | null;
  letterhead_id?: number | null;
  recipients: string;
  cc_recipients: string | null;
  subject: string;
  body: string;
  day_of_month: number;
  send_hour: number;
  send_minute: number;
  month_offset: -1 | 0;
  is_active: boolean;
  last_run_at: string | null;
  last_status: "sent" | "error" | null;
  last_error: string | null;
  created_at: string | null;
  history_report_id?: number | null;
}