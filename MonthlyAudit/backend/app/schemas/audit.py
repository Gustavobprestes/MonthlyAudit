from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class StrictInputModel(BaseModel):
    """Bloqueia campos extras não declarados (proteção contra Mass Assignment / BOPLA)."""

    model_config = ConfigDict(extra="forbid")


class GoogleLoginRequest(StrictInputModel):
    credential: str = Field(..., min_length=20, max_length=8192)


class UserRoleUpdate(StrictInputModel):
    role: Literal["admin", "user"]


class UserAccountOut(BaseModel):
    id: int
    email: str
    name: str
    picture: str
    role: str
    is_env_locked: bool = False
    last_login: datetime | None = None
    terms_accepted_at: datetime | None = None
    terms_version: str | None = None

    model_config = ConfigDict(from_attributes=True)


class TermsAcceptanceRequest(StrictInputModel):
    terms_version: str = Field(..., min_length=3, max_length=32)
    acknowledged: Literal[True]


class LgpdRetentionPurgeRequest(StrictInputModel):
    retention_months: int = Field(24, ge=6, le=120)


class SecurityAuditLogOut(BaseModel):
    id: int
    actor_email: str
    actor_role: str
    action: str
    resource_type: str | None = None
    resource_id: str | None = None
    details: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class ClientAccountCreate(StrictInputModel):
    registry_class: str = Field("Classe 1", min_length=2, max_length=150)
    registry_type: str | None = Field(None, max_length=180)
    holder_name: str = Field(..., min_length=2, max_length=255)
    legal_name: str | None = Field(None, max_length=255)
    document_number: str | None = Field(None, max_length=40)
    cns_code: str | None = Field(None, max_length=40)
    address: str | None = Field(None, max_length=500)
    emails: list[str] = Field(default_factory=list, max_length=25)
    whatsapp_numbers: list[str] = Field(default_factory=list, max_length=25)
    glpi_entity_id: int | None = None
    source_ticket_id: int | None = None
    client_mapping_id: int | None = None


class ClientAccountUpdate(StrictInputModel):
    registry_class: str | None = Field(None, min_length=2, max_length=150)
    registry_type: str | None = Field(None, max_length=180)
    holder_name: str | None = Field(None, min_length=2, max_length=255)
    legal_name: str | None = Field(None, max_length=255)
    document_number: str | None = Field(None, max_length=40)
    cns_code: str | None = Field(None, max_length=40)
    address: str | None = Field(None, max_length=500)
    emails: list[str] | None = Field(None, max_length=25)
    whatsapp_numbers: list[str] | None = Field(None, max_length=25)
    glpi_entity_id: int | None = None
    source_ticket_id: int | None = None
    client_mapping_id: int | None = None


class ClientAccountOut(BaseModel):
    id: int
    registry_class: str
    registry_type: str | None = None
    holder_name: str
    legal_name: str | None = None
    document_number: str | None = None
    cns_code: str | None = None
    address: str | None = None
    emails: list[str] = Field(default_factory=list)
    whatsapp_numbers: list[str] = Field(default_factory=list)
    glpi_entity_id: int | None = None
    source_ticket_id: int | None = None
    created_by: str | None = None
    created_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class ClientMappingCreate(StrictInputModel):
    glpi_entity_id: int = Field(..., ge=0)
    display_name: str = Field(..., min_length=2, max_length=255)
    bitdefender_company_id: str | None = Field(None, max_length=120)
    bitdefender_company_ids: list[str] | None = Field(None, max_length=20)
    zabbix_host_slug: str | None = Field(None, max_length=180)
    is_cartorio: bool = False
    client_account_id: int | None = None

    @model_validator(mode="after")
    def sync_bitdefender_companies(self) -> "ClientMappingCreate":
        raw_ids: list[str] = []
        if self.bitdefender_company_ids is not None:
            raw_ids = [str(cid or "").strip() for cid in self.bitdefender_company_ids]
        elif self.bitdefender_company_id and self.bitdefender_company_id.strip():
            raw_ids = [
                part.strip()
                for part in self.bitdefender_company_id.replace(";", ",").split(",")
            ]

        deduped: list[str] = []
        seen: set[str] = set()
        for cid in raw_ids:
            if not cid:
                continue
            if len(cid) > 120:
                raise ValueError("ID de entidade Bitdefender excede 120 caracteres.")
            if cid not in seen:
                seen.add(cid)
                deduped.append(cid)

        self.bitdefender_company_ids = deduped
        self.bitdefender_company_id = deduped[0] if deduped else None
        return self


class ClientMappingOut(BaseModel):
    id: int
    glpi_entity_id: int
    display_name: str
    bitdefender_company_id: str | None = None
    bitdefender_company_ids: list[str] = Field(default_factory=list)
    zabbix_host_slug: str | None = None
    is_cartorio: bool = False
    client_account_id: int | None = None

    model_config = ConfigDict(from_attributes=True)

    @model_validator(mode="after")
    def ensure_company_ids(self) -> "ClientMappingOut":
        if not self.bitdefender_company_ids and self.bitdefender_company_id:
            self.bitdefender_company_ids = [self.bitdefender_company_id.strip()]
        return self


class ReportTemplateCreate(StrictInputModel):
    name: str = Field(..., min_length=2, max_length=150)
    show_glpi_tickets: bool = True
    show_glpi_inventory: bool = True
    show_provimento_cnj: bool = True
    show_plantao_obito: bool = True
    show_bitdefender: bool = True
    show_backups: bool = True
    letterhead_id: int | None = None
    default_executive_summary: str = Field("", max_length=5000)
    section_texts: dict[str, str] = Field(default_factory=dict)


class ReportTemplateOut(BaseModel):
    id: int
    name: str
    show_glpi_tickets: bool = True
    show_glpi_inventory: bool = True
    show_provimento_cnj: bool = True
    show_plantao_obito: bool = True
    show_bitdefender: bool = True
    show_backups: bool = True
    letterhead_id: int | None = None
    default_executive_summary: str = ""
    section_texts: dict[str, str] = Field(default_factory=dict)

    model_config = ConfigDict(from_attributes=True)


class EditableAuditPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")

    client_mapping_id: int
    client_name: str = Field(..., min_length=1, max_length=255)
    reference_month: str = Field(..., pattern=r"^\d{4}-\d{2}$")
    template_name: str = Field("Padrão Completo Softlan TI", max_length=180)
    show_glpi_tickets: bool = True
    show_glpi_inventory: bool = True
    show_provimento_cnj: bool = True
    show_plantao_obito: bool = True
    show_bitdefender: bool = True
    show_backups: bool = True
    executive_summary: str = Field("", max_length=8000)
    section_texts: dict[str, str] = Field(default_factory=dict)
    holder_info: dict[str, Any] | None = None
    glpi_summary: dict[str, Any] = Field(default_factory=dict)
    provimento_cnj: dict[str, Any] | None = None
    plantao_obito: list[dict[str, Any]] = Field(default_factory=list)
    bitdefender_summary: dict[str, Any] | None = None
    backup_summary: dict[str, Any] | None = None
    unified_assets: list[dict[str, Any]] = Field(default_factory=list)
    letterhead_id: int | None = None


class SignatureCardUpdate(StrictInputModel):
    image_data: str = Field(..., min_length=30, max_length=2_800_000)


class ScheduledEmailJobCreate(StrictInputModel):
    client_mapping_id: int
    template_id: int | None = None
    recipients: str | list[str] = ""
    cc_recipients: str | list[str] | None = None
    subject: str = Field(..., min_length=3, max_length=255)
    body: str = Field(..., min_length=3, max_length=10000)
    day_of_month: int = Field(1, ge=1, le=28)
    send_hour: int = Field(8, ge=0, le=23)
    send_minute: int = Field(0, ge=0, le=59)
    month_offset: Literal[-1, 0] = -1
    is_active: bool = True
    include_signature_card: bool = True
    history_report_id: int | None = None
    letterhead_id: int | None = None
    dispatch_channel: Literal["email", "whatsapp", "both"] = "email"
    whatsapp_recipients: list[str] = Field(default_factory=list, max_length=25)
    whatsapp_template_id: int | None = None


class ScheduledEmailJobUpdate(StrictInputModel):
    client_mapping_id: int | None = None
    template_id: int | None = None
    recipients: str | list[str] | None = None
    cc_recipients: str | list[str] | None = None
    subject: str | None = Field(None, min_length=3, max_length=255)
    body: str | None = Field(None, min_length=3, max_length=10000)
    day_of_month: int | None = Field(None, ge=1, le=28)
    send_hour: int | None = Field(None, ge=0, le=23)
    send_minute: int | None = Field(None, ge=0, le=59)
    month_offset: Literal[-1, 0] | None = None
    is_active: bool | None = None
    include_signature_card: bool | None = None
    history_report_id: int | None = None
    letterhead_id: int | None = None
    dispatch_channel: Literal["email", "whatsapp", "both"] | None = None
    whatsapp_recipients: list[str] | None = Field(None, max_length=25)
    whatsapp_template_id: int | None = None


class ScheduledEmailJobOut(BaseModel):
    id: int
    owner_email: str
    client_mapping_id: int
    template_id: int | None
    recipients: str
    cc_recipients: str | None
    subject: str
    body: str
    day_of_month: int
    send_hour: int
    send_minute: int
    month_offset: int
    is_active: bool
    include_signature_card: bool = True
    last_run_at: datetime | None = None
    last_status: str | None = None
    last_error: str | None = None
    created_at: datetime | None = None
    history_report_id: int | None = None
    letterhead_id: int | None = None
    dispatch_channel: str = "email"
    whatsapp_recipients: list[str] = Field(default_factory=list)
    whatsapp_template_id: int | None = None

    model_config = ConfigDict(from_attributes=True)


class SendHistoryEmailRequest(StrictInputModel):
    recipients: str | list[str]
    cc_recipients: str | list[str] | None = None
    subject: str = Field(..., min_length=3, max_length=255)
    body: str = Field(..., min_length=3, max_length=10000)
    include_signature_card: bool = True
    include_signature: bool | None = None


class PdfLetterheadCreate(StrictInputModel):
    name: str = Field(..., min_length=2, max_length=150)
    image_data: str = Field(..., min_length=30, max_length=6_000_000)
    margin_top_mm: int = Field(34, ge=10, le=80)
    margin_bottom_mm: int = Field(24, ge=10, le=60)
    hide_default_header: bool = True
    hide_default_footer: bool = True