export type UserRole = "admin" | "user";

export type AppTheme =
  | "softlan"
  | "liquid-glass"
  | "claymorphism"
  | "brutalism"
  | "minimalism"
  | "light"
  | "dark"
  | "editorial-navy"
  | "cobalt-mint"
  | "obsidian-gold"
  | "sage-terracotta"
  | "crimson-amber"
  | "amethyst-magenta";

export type DashboardTabKey =
  | "home"
  | "audit"
  | "whatsapp"
  | "schedules"
  | "history"
  | "ecosystems"
  | "accounts"
  | "pdf-studio"
  | "admin";

export interface UserProfile {
  id?: number;
  sub: string;
  email?: string;
  name: string;
  picture?: string | null;
  role: UserRole;
  terms_accepted?: boolean;
  terms_version?: string;
  terms_accepted_at?: string | null;
}

export interface UserAccount {
  id: number;
  email: string;
  full_name: string | null;
  picture_url: string | null;
  role: UserRole;
  is_active: boolean;
  gmail_connected_email: string | null;
  has_signature: boolean;
  terms_accepted_at?: string | null;
  terms_version?: string | null;
}

export interface ManagedUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  is_active?: boolean;
  is_env_locked?: boolean;
}

export interface GmailStatus {
  connected: boolean;
  status_warning?: string | null;
  email: string | null;
  connected_at?: string | null;
  has_signature_card?: boolean;
  signature_card_data?: string | null;
}

export interface SecurityAuditLogItem {
  id: number;
  actor_email: string;
  actor_role: string;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface LgpdRetentionPurgeResult {
  purged: boolean;
  retention_months: number;
  cutoff_iso: string;
  deleted_history: number;
  deleted_whatsapp_logs: number;
  deleted_audit_logs: number;
}

export interface LgpdAnonymizeResult {
  anonymized: boolean;
  account_id: number;
  scrubbed_whatsapp_logs: number;
}

export interface DigisacServiceItem {
  id: string;
  name: string;
  status?: string | null;
}

export interface DigisacConfig {
  provider: string;
  base_url: string;
  has_token: boolean;
  masked_token: string | null;
  default_service_id: string | null;
  default_service_name: string | null;
  is_enabled: boolean;
  updated_by_email: string | null;
  updated_at: string | null;
}

export interface DigisacStatus {
  configured: boolean;
  base_url: string;
  default_service_id: string | null;
  default_service_name: string | null;
  services: DigisacServiceItem[];
}

export interface ClientAccount {
  id: number;
  registry_class: string | null;
  registry_type?: string | null;
  holder_name: string;
  legal_name: string | null;
  cns_code: string | null;
  document_number: string | null;
  address: string | null;
  emails: string[];
  whatsapp_numbers: string[];
  notes?: string | null;
  glpi_entity_id?: number | null;
  source_ticket_id?: number | null;
  created_at?: string;
}

export interface GlpiHolderExtraction {
  found_ticket: boolean;
  ticket_id: number | null;
  ticket_title: string;
  raw_description: string;
  registry_class: string | null;
  registry_type?: string | null;
  holder_name: string | null;
  legal_name: string | null;
  cns_code: string | null;
  document_number: string | null;
  address: string | null;
  emails: string[];
  phones?: string[];
}

export interface JusticaAbertaSearchItem {
  cns: string;
  cns_formatted: string;
  denominacao_fantasia: string;
  denominacao_padrao: string;
  registry_type: string;
  holder_name: string | null;
  holder_role: string | null;
  cidade: string;
  uf: string;
  status: string;
}

export interface JusticaAbertaSearchResponse {
  total: number;
  items: JusticaAbertaSearchItem[];
}

export interface JusticaAbertaRevenuePeriod {
  periodo: string;
  arrecadacao: number;
  atos_praticados: number | null;
}

export interface JusticaAbertaDetail {
  cns: string;
  cns_code: string;
  registry_class: string | null;
  registry_type: string;
  raw_attributions: string | null;
  holder_name: string | null;
  holder_role: string | null;
  substitutes: string | null;
  legal_name: string | null;
  address: string | null;
  cidade: string | null;
  uf: string | null;
  status: string;
  emails: string[];
  phones: string[];
  phone_is_mobile: boolean;
  semestral_average: number | null;
  reference_year: number | null;
  calculation_note: string | null;
  borderline_warning: string | null;
  revenue_periods: JusticaAbertaRevenuePeriod[];
}

export interface ClientMapping {
  id: number;
  glpi_entity_id: number;
  glpi_entity_name: string;
  display_name: string;
  bitdefender_company_id: string | null;
  bitdefender_company_ids?: string[];
  bitdefender_company_name?: string | null;
  bitdefender_company_names?: string[];
  zabbix_host_slug: string | null;
  zabbix_host_name?: string | null;
  is_cartorio: boolean;
  is_active?: boolean;
  client_account_id: number | null;
  client_account?: ClientAccount | null;
}

export interface PdfLetterhead {
  id: number;
  name: string;
  image_data: string;
  margin_top_mm: number;
  margin_bottom_mm: number;
  hide_default_header: boolean;
  hide_default_footer: boolean;
  created_at?: string;
}

export interface ReportTemplate {
  id: number;
  name: string;
  description?: string | null;
  show_executive_summary?: boolean;
  show_glpi_tickets: boolean;
  show_glpi_inventory: boolean;
  show_glpi_assets?: boolean;
  show_plantao_obito: boolean;
  show_provimento_cnj: boolean;
  show_bitdefender: boolean;
  show_backups: boolean;
  show_zabbix_backup?: boolean;
  show_zabbix_storage?: boolean;
  default_executive_summary: string | null;
  section_texts?: Record<string, string>;
  letterhead_id: number | null;
  letterhead?: PdfLetterhead | null;
  created_at?: string;
}

export interface WhatsappMessageTemplate {
  id: number;
  name: string;
  description: string | null;
  message_body: string;
  is_default: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface WhatsappDispatchLog {
  id: number;
  client_mapping_id: number | null;
  history_report_id: number | null;
  client_name: string;
  reference_month: string;
  recipient_phone: string;
  recipient_label: string | null;
  message_sent: string;
  pdf_filename: string;
  trigger_source: "manual" | "batch" | "schedule" | string;
  dispatched_by_email: string;
  status: "sent" | "error" | string;
  digisac_message_id: string | null;
  error_detail: string | null;
  created_at: string;
}

export interface UnifiedAsset {
  endpoint_id: string;
  hostname: string;
  ip: string;
  os: string;
  cpu: string;
  ram: string;
  gpu: string;
  is_protected: boolean;
  blocked_count: number;
  remediation_status: string;
}

export type BackupStatusTone =
  | "ok"
  | "info"
  | "weekend"
  | "standby"
  | "warning"
  | "legacy"
  | "error"
  | "hidden";

export interface BackupTimelinePoint {
  date: string;
  ok: boolean;
  status_code?: number;
  status_label?: string;
  tone?: BackupStatusTone;
}

export interface BackupChannelSummary {
  key?: string;
  channel: string;
  status_code?: number;
  status: string;
  tone?: BackupStatusTone;
  is_healthy: boolean;
  is_legacy?: boolean;
  sla_30d_percent: number;
  ok_days?: number;
  evaluated_days?: number;
  exempt_days?: number;
  total_days?: number;
  last_check: string;
  timeline?: BackupTimelinePoint[];
}

export interface BackupRotationSummary {
  has_rotation: boolean;
  status_code: number;
  status_label: string;
  status_tone: BackupStatusTone;
  days_without_swap: number;
  days_tone: "ok" | "warning" | "error";
  is_compliant: boolean;
}

export interface BackupDiskUsageItem {
  volume: string;
  used_percent: number;
  status?: string;
  status_code?: number;
  tone?: "ok" | "warning" | "alert" | "critical";
}

export interface AuditPayload {
  client_mapping_id: number;
  client_name: string;
  reference_month: string;
  template_name?: string;
  letterhead_id?: number | null;
  holder_info?: Record<string, unknown> | null;
  executive_summary?: string;
  section_texts?: Record<string, string>;
  show_glpi_tickets: boolean;
  show_glpi_inventory: boolean;
  show_provimento_cnj: boolean;
  show_plantao_obito: boolean;
  show_bitdefender: boolean;
  show_backups: boolean;
  glpi_summary?: {
    total_opened: number;
    total_resolved: number;
    sla_percent?: number;
  };
  bitdefender_summary?: {
    used_seats?: number;
    total_seats?: number;
    managed_endpoints?: number;
    total_endpoints?: number;
    expiration_date?: string | null;
    total_blocked_events?: number;
    security_health_percent?: number;
    company_ids?: string[];
    company_count?: number;
  };
  backup_summary?: {
    host_slug: string;
    host_name?: string;
    overall_sla_percent: number;
    active_channels: BackupChannelSummary[];
    disk_usage?: BackupDiskUsageItem[];
    audit_summary?: string;
    audit_summary_parts?: string[];
    rotation?: BackupRotationSummary;
    error_channels_count?: number;
    warning_channels_count?: number;
    analyst_note?: string;
    error?: string | null;
  };
  provimento_cnj?: {
    has_project: boolean;
    ticket_id?: number;
    project_title?: string;
    progress_percent: number;
    tasks: {
      id: number;
      title: string;
      completed: boolean;
      date?: string;
      completed_date?: string;
    }[];
  };
  plantao_obito?: {
    ticket_id: number;
    title: string;
    status: string;
    opened_at: string;
    closed_at: string;
    technician: string;
    validation_text: string;
  }[];
  unified_assets: UnifiedAsset[];
  [key: string]: any;
}

export interface HistoryRecord {
  id: number;
  client_mapping_id: number;
  client_name: string;
  reference_month: string;
  template_name: string;
  generated_by: string;
  sha256_hash: string;
  created_at?: string;
}

export interface AuditHistoryItem {
  id: number;
  client_mapping_id: number;
  client_display_name: string;
  holder_name: string | null;
  reference_month: string;
  generated_by_email: string;
  sha256_hash: string;
  created_at: string;
}

export type DispatchChannel = "email" | "whatsapp" | "both";

export interface ScheduledEmailJob {
  id: number;
  owner_email?: string;
  client_mapping_id: number;
  client_display_name?: string;
  template_id: number | null;
  template_name?: string | null;
  letterhead_id?: number | null;
  letterhead_name?: string | null;
  history_report_id?: number | null;
  dispatch_channel?: DispatchChannel;
  recipients: string[] | string;
  cc_recipients?: string | null;
  subject?: string;
  subject_template?: string | null;
  body?: string;
  body_template?: string | null;
  whatsapp_recipients?: string[];
  whatsapp_template_id?: number | null;
  whatsapp_template_name?: string | null;
  day_of_month: number;
  send_hour: number;
  send_minute: number;
  month_offset: number;
  run_once_date?: string | null;
  is_active: boolean;
  include_signature_card?: boolean;
  last_status?: string | null;
  last_error?: string | null;
  last_run_at?: string | null;
  last_run_status?: string | null;
  last_run_error?: string | null;
}

export type ScheduledJob = ScheduledEmailJob;

export interface SectionToggles {
  show_executive_summary: boolean;
  show_glpi_tickets: boolean;
  show_glpi_assets: boolean;
  show_plantao_obito: boolean;
  show_provimento_cnj: boolean;
  show_bitdefender: boolean;
  show_zabbix_backup: boolean;
  show_zabbix_storage: boolean;
}