from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


class GoogleLoginRequest(BaseModel):
    credential: str = Field(..., min_length=20)


class UserRoleUpdate(BaseModel):
    role: Literal["admin", "user"]


class UserAccountOut(BaseModel):
    id: int
    email: str
    name: str
    picture: str
    role: str
    is_env_locked: bool = False
    last_login: datetime | None = None

    class Config:
        from_attributes = True

class ClientAccountCreate(BaseModel):
    registry_class: str = Field("Classe 1", min_length=2, max_length=150)
    registry_type: str | None = Field(None, max_length=180)
    holder_name: str = Field(..., min_length=2, max_length=255)
    legal_name: str | None = None
    document_number: str | None = None
    cns_code: str | None = None
    address: str | None = None
    emails: list[str] = Field(default_factory=list)
    whatsapp_numbers: list[str] = Field(default_factory=list)
    glpi_entity_id: int | None = None
    source_ticket_id: int | None = None
    client_mapping_id: int | None = None


class ClientAccountUpdate(BaseModel):
    registry_class: str | None = None
    registry_type: str | None = Field(None, max_length=180)
    holder_name: str | None = None
    legal_name: str | None = None
    document_number: str | None = None
    cns_code: str | None = None
    address: str | None = None
    emails: list[str] | None = None
    whatsapp_numbers: list[str] | None = None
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

    class Config:
        from_attributes = True

class ClientMappingCreate(BaseModel):
    glpi_entity_id: int
    display_name: str = Field(..., min_length=2, max_length=255)
    bitdefender_company_id: str | None = None
    zabbix_host_slug: str | None = None
    is_cartorio: bool = False
    client_account_id: int | None = None


class ClientMappingOut(ClientMappingCreate):
    id: int

    class Config:
        from_attributes = True


class ReportTemplateCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    show_glpi_tickets: bool = True
    show_glpi_inventory: bool = True
    show_provimento_cnj: bool = True
    show_plantao_obito: bool = True
    show_bitdefender: bool = True
    show_backups: bool = True
    letterhead_id: int | None = None
    default_executive_summary: str = ""


class ReportTemplateOut(ReportTemplateCreate):
    id: int

    class Config:
        from_attributes = True


class EditableAuditPayload(BaseModel):
    client_mapping_id: int
    client_name: str
    reference_month: str = Field(..., pattern=r"^\d{4}-\d{2}$")
    template_name: str = "Padrão Completo Softlan TI"
    show_glpi_tickets: bool = True
    show_glpi_inventory: bool = True
    show_provimento_cnj: bool = True
    show_plantao_obito: bool = True
    show_bitdefender: bool = True
    show_backups: bool = True
    executive_summary: str = ""
    glpi_summary: dict[str, Any] = {}
    provimento_cnj: dict[str, Any] | None = None
    plantao_obito: list[dict[str, Any]] = []
    bitdefender_summary: dict[str, Any] | None = None
    backup_summary: dict[str, Any] | None = None
    unified_assets: list[dict[str, Any]] = []
    letterhead_id: int | None = None


class SignatureCardUpdate(BaseModel):
    image_data: str = Field(..., min_length=30)


class ScheduledEmailJobCreate(BaseModel):
    client_mapping_id: int
    template_id: int | None = None
    recipients: str = Field(..., min_length=5)
    cc_recipients: str | None = None
    subject: str = Field(..., min_length=3, max_length=255)
    body: str = Field(..., min_length=3)
    day_of_month: int = Field(1, ge=1, le=28)
    send_hour: int = Field(8, ge=0, le=23)
    send_minute: int = Field(0, ge=0, le=59)
    month_offset: Literal[-1, 0] = -1
    is_active: bool = True
    include_signature_card: bool = True
    history_report_id: int | None = None
    letterhead_id: int | None = None


class ScheduledEmailJobUpdate(BaseModel):
    client_mapping_id: int | None = None
    template_id: int | None = None
    recipients: str | None = None
    cc_recipients: str | None = None
    subject: str | None = None
    body: str | None = None
    day_of_month: int | None = Field(None, ge=1, le=28)
    send_hour: int | None = Field(None, ge=0, le=23)
    send_minute: int | None = Field(None, ge=0, le=59)
    month_offset: Literal[-1, 0] | None = None
    is_active: bool | None = None
    include_signature_card: bool | None = None
    history_report_id: int | None = None
    letterhead_id: int | None = None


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

    class Config:
        from_attributes = True


class SendHistoryEmailRequest(BaseModel):
    recipients: str = Field(..., min_length=5)
    cc_recipients: str | None = None
    subject: str = Field(..., min_length=3, max_length=255)
    body: str = Field(..., min_length=3)
    include_signature_card: bool = True


class PdfLetterheadCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    image_data: str = Field(..., min_length=30)
    margin_top_mm: int = Field(34, ge=10, le=80)
    margin_bottom_mm: int = Field(24, ge=10, le=60)
    hide_default_header: bool = True
    hide_default_footer: bool = True