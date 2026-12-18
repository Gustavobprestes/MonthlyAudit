from datetime import datetime
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class UserAccount(Base):
    """Gerenciamento de usuários e permissões (admin vs user) sincronizado com o PostgreSQL."""

    __tablename__ = "user_accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    picture: Mapped[str | None] = mapped_column(String(512), nullable=True)
    role: Mapped[str] = mapped_column(String(32), default="user", nullable=False)
    gmail_refresh_token_enc: Mapped[str | None] = mapped_column(Text, nullable=True)
    gmail_connected_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    email_signature_data: Mapped[str | None] = mapped_column(Text, nullable=True)
    terms_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    terms_version: Mapped[str | None] = mapped_column(String(32), nullable=True)
    last_login: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class SystemIntegrationConfig(Base):
    """Configurações persistentes e criptografadas de integrações corporativas (ex: Digisac)."""

    __tablename__ = "system_integration_configs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    provider: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    base_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    api_token_enc: Mapped[str | None] = mapped_column(Text, nullable=True)
    default_service_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    default_service_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    updated_by_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class ClientAccount(Base):
    """Cadastro de informações do titular da serventia extrajudicial ou conta corporativa."""

    __tablename__ = "client_accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    registry_class: Mapped[str] = mapped_column(
        String(150), default="Classe 1", nullable=False
    )
    registry_type: Mapped[str | None] = mapped_column(String(180), nullable=True)
    holder_name: Mapped[str] = mapped_column(String(255), nullable=False)
    legal_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    document_number: Mapped[str | None] = mapped_column(String(40), nullable=True)
    cns_code: Mapped[str | None] = mapped_column(String(40), nullable=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    emails: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    whatsapp_numbers: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    glpi_entity_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    source_ticket_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_by: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ClientMapping(Base):
    """Mapeia a identidade unificada do cliente entre GLPI, Bitdefender (1 ou N entidades), Zabbix e Titular."""

    __tablename__ = "client_mappings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    glpi_entity_id: Mapped[int] = mapped_column(Integer, unique=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(255), nullable=False)
    bitdefender_company_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    bitdefender_company_ids: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    zabbix_host_slug: Mapped[str | None] = mapped_column(String(128), nullable=True)
    is_cartorio: Mapped[bool] = mapped_column(Boolean, default=True)
    client_account_id: Mapped[int | None] = mapped_column(
        ForeignKey("client_accounts.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class PdfLetterhead(Base):
    """Papéis timbrados A4 (PNG/JPG/WebP) armazenados para uso nos relatórios PDF."""

    __tablename__ = "pdf_letterheads"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(150), unique=True, nullable=False)
    image_data: Mapped[str] = mapped_column(Text, nullable=False)
    margin_top_mm: Mapped[int] = mapped_column(Integer, default=34, nullable=False)
    margin_bottom_mm: Mapped[int] = mapped_column(Integer, default=24, nullable=False)
    hide_default_header: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    hide_default_footer: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_by: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ReportTemplate(Base):
    """Padrões reutilizáveis de relatórios com textos personalizáveis por numeração."""

    __tablename__ = "report_templates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(150), unique=True, nullable=False)
    description: Mapped[str | None] = mapped_column(String(500), nullable=True)
    show_glpi_tickets: Mapped[bool] = mapped_column(Boolean, default=True)
    show_glpi_inventory: Mapped[bool] = mapped_column(Boolean, default=True)
    show_provimento_cnj: Mapped[bool] = mapped_column(Boolean, default=True)
    show_plantao_obito: Mapped[bool] = mapped_column(Boolean, default=True)
    show_bitdefender: Mapped[bool] = mapped_column(Boolean, default=True)
    show_backups: Mapped[bool] = mapped_column(Boolean, default=True)
    letterhead_id: Mapped[int | None] = mapped_column(
        ForeignKey("pdf_letterheads.id", ondelete="SET NULL"), nullable=True
    )
    default_executive_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    section_texts: Mapped[dict[str, str]] = mapped_column(JSONB, default=dict, nullable=False)
    created_by: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class WhatsappMessageTemplate(Base):
    """Modelos de mensagem padrão para envios via WhatsApp (Digisac)."""

    __tablename__ = "whatsapp_message_templates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(String(512), nullable=True)
    message_body: Mapped[str] = mapped_column(Text, nullable=False)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class AuditReportHistory(Base):
    """Histórico imutável de auditorias geradas e exportadas."""

    __tablename__ = "audit_report_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    client_mapping_id: Mapped[int] = mapped_column(ForeignKey("client_mappings.id"), nullable=False)
    client_name: Mapped[str] = mapped_column(String(255), nullable=False)
    reference_month: Mapped[str] = mapped_column(String(7), nullable=False)
    template_name: Mapped[str] = mapped_column(String(150), nullable=False)
    snapshot_payload: Mapped[dict] = mapped_column(JSONB, nullable=False)
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    generated_by: Mapped[str] = mapped_column(String(255), nullable=False)
    generated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ScheduledEmailJob(Base):
    """Agendamento recorrente mensal de envio de relatório PDF via Gmail e/ou WhatsApp Digisac."""

    __tablename__ = "scheduled_email_jobs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    owner_email: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    client_mapping_id: Mapped[int] = mapped_column(ForeignKey("client_mappings.id"), nullable=False)
    template_id: Mapped[int | None] = mapped_column(ForeignKey("report_templates.id"), nullable=True)
    letterhead_id: Mapped[int | None] = mapped_column(
        ForeignKey("pdf_letterheads.id"), nullable=True
    )
    history_report_id: Mapped[int | None] = mapped_column(
        ForeignKey("audit_report_history.id"), nullable=True
    )
    dispatch_channel: Mapped[str] = mapped_column(String(32), default="email", nullable=False)
    recipients: Mapped[str] = mapped_column(Text, default="", nullable=False)
    cc_recipients: Mapped[str | None] = mapped_column(Text, nullable=True)
    subject: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    body: Mapped[str] = mapped_column(Text, default="", nullable=False)
    whatsapp_recipients: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    whatsapp_template_id: Mapped[int | None] = mapped_column(
        ForeignKey("whatsapp_message_templates.id", ondelete="SET NULL"), nullable=True
    )
    day_of_month: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    send_hour: Mapped[int] = mapped_column(Integer, default=8, nullable=False)
    send_minute: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    month_offset: Mapped[int] = mapped_column(Integer, default=-1, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    include_signature_card: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class WhatsappDispatchLog(Base):
    """Log auditável de todos os disparos de relatórios PDF realizados via Digisac (WhatsApp)."""

    __tablename__ = "whatsapp_dispatch_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    client_mapping_id: Mapped[int | None] = mapped_column(
        ForeignKey("client_mappings.id", ondelete="SET NULL"), nullable=True
    )
    history_report_id: Mapped[int | None] = mapped_column(
        ForeignKey("audit_report_history.id", ondelete="SET NULL"), nullable=True
    )
    client_name: Mapped[str] = mapped_column(String(255), nullable=False)
    reference_month: Mapped[str] = mapped_column(String(16), nullable=False)
    recipient_phone: Mapped[str] = mapped_column(String(64), nullable=False)
    recipient_label: Mapped[str | None] = mapped_column(String(255), nullable=True)
    message_sent: Mapped[str] = mapped_column(Text, nullable=False)
    pdf_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    trigger_source: Mapped[str] = mapped_column(String(64), default="manual", nullable=False)
    dispatched_by_email: Mapped[str] = mapped_column(String(255), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="sent", nullable=False)
    digisac_message_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    error_detail: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())