import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Building2,
  DownloadCloud,
  FileText,
  Link2,
  Mail,
  Pencil,
  Plus,
  Save,
  Search,
  Send,
  Smartphone,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { AnimatedSelect } from "../../../components/AnimatedSelect";
import type { ToastTone } from "../../../components/ToastStack";
import { apiFetch } from "../../../lib/api";
import { pageTransitionVariants } from "../../../lib/motion";
import { normalizeSearch } from "../constants";
import type {
  ClientAccount,
  ClientMapping,
  GlpiHolderExtraction,
} from "../../../types/audit";

interface ClientAccountsTabProps {
  clients: ClientMapping[];
  clientAccounts: ClientAccount[];
  preselectedClient?: ClientMapping | null;
  onClearPreselectedClient?: () => void;
  onAccountSaved: (account: ClientAccount, linkedMappingId: number | null) => void;
  onDeleteAccount: (account: ClientAccount) => void;
  onSendToAccount: (clientId: string) => void;
  onNotify: (msg: string, tone?: ToastTone) => void;
}

const REGISTRY_CLASSES = [
  "Registro de Imóveis",
  "Tabelionato de Notas",
  "Tabelionato de Protesto",
  "Registro Civil das Pessoas Naturais (RCPN)",
  "Tabelionato de Notas e Registro Civil (RCPN)",
  "Registro de Títulos e Documentos e Pessoas Jurídicas",
  "Ofício Distribuidor",
  "Serventia Extrajudicial",
  "Corporativo / Empresa",
];

export function ClientAccountsTab({
  clients,
  clientAccounts,
  preselectedClient,
  onClearPreselectedClient,
  onAccountSaved,
  onDeleteAccount,
  onSendToAccount,
  onNotify,
}: ClientAccountsTabProps) {
  const [glpiEntities, setGlpiEntities] = useState<
    { id: number; name: string; completename?: string }[]
  >([]);
  const [selectedGlpiEntityId, setSelectedGlpiEntityId] = useState<string>("");
  const [extracting, setExtracting] = useState(false);
  const [rawTicketPreview, setRawTicketPreview] = useState<{
    id: number | null;
    title: string;
    text: string;
  } | null>(null);
  const [showRawTicket, setShowRawTicket] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [linkedMappingId, setLinkedMappingId] = useState<string>("");
  const [registryClass, setRegistryClass] = useState<string>("Registro de Imóveis");
  const [holderName, setHolderName] = useState<string>("");
  const [legalName, setLegalName] = useState<string>("");
  const [cnsCode, setCnsCode] = useState<string>("");
  const [documentNumber, setDocumentNumber] = useState<string>("");
  const [address, setAddress] = useState<string>("");
  const [emails, setEmails] = useState<string[]>(["", "", ""]);
  const [whatsappNumbers, setWhatsappNumbers] = useState<string[]>(["", ""]);
  const [sourceTicketId, setSourceTicketId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");

  useEffect(() => {
    apiFetch<{ glpi_entities: { id: number; name: string; completename?: string }[] }>(
      "/api/v1/integrations/discover"
    )
      .then((res) => setGlpiEntities(res.glpi_entities || []))
      .catch(() => {});
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setLinkedMappingId("");
    setSelectedGlpiEntityId("");
    setRegistryClass("Registro de Imóveis");
    setHolderName("");
    setLegalName("");
    setCnsCode("");
    setDocumentNumber("");
    setAddress("");
    setEmails(["", "", ""]);
    setWhatsappNumbers(["", ""]);
    setSourceTicketId(null);
    setRawTicketPreview(null);
    setShowRawTicket(false);
  };

  useEffect(() => {
    if (!preselectedClient) return;
    resetForm();
    setLinkedMappingId(String(preselectedClient.id));
    setSelectedGlpiEntityId(String(preselectedClient.glpi_entity_id));
    setLegalName(preselectedClient.display_name);
    onClearPreselectedClient?.();
  }, [preselectedClient]);

  const handleSelectEcosystem = (mappingId: string) => {
    setLinkedMappingId(mappingId);
    const found = clients.find((c) => String(c.id) === mappingId);
    if (found) {
      setSelectedGlpiEntityId(String(found.glpi_entity_id));
      if (!legalName.trim()) {
        setLegalName(found.display_name);
      }
    }
  };

  const handleExtractFromGlpi = async () => {
    if (!selectedGlpiEntityId) {
      onNotify("Selecione uma entidade GLPI ou Ecossistema para importar o chamado.", "warning");
      return;
    }
    setExtracting(true);
    try {
      const data = await apiFetch<GlpiHolderExtraction>(
        `/api/v1/glpi/extract-holder/${selectedGlpiEntityId}`
      );

      if (data.registry_class) setRegistryClass(data.registry_class);
      if (data.holder_name) setHolderName(data.holder_name);
      if (data.legal_name) setLegalName(data.legal_name);
      if (data.cns_code) setCnsCode(data.cns_code);
      if (data.document_number) setDocumentNumber(data.document_number);
      if (data.address) setAddress(data.address);
      if (data.emails && data.emails.length > 0) {
        const padded = [...data.emails];
        while (padded.length < 3) padded.push("");
        setEmails(padded);
      }
      if (data.phones && data.phones.length > 0) {
        const paddedPhones = [...data.phones];
        while (paddedPhones.length < 2) paddedPhones.push("");
        setWhatsappNumbers(paddedPhones);
      }
      setSourceTicketId(data.ticket_id);

      if (!linkedMappingId) {
        const matchedClient = clients.find(
          (c) => String(c.glpi_entity_id) === selectedGlpiEntityId
        );
        if (matchedClient) setLinkedMappingId(String(matchedClient.id));
      }

      if (data.found_ticket) {
        setRawTicketPreview({
          id: data.ticket_id,
          title: data.ticket_title,
          text: data.raw_description,
        });
        onNotify(
          `Dados extraídos do chamado #${data.ticket_id}! Revise ou complete os campos manualmente.`,
          "success"
        );
      } else {
        setRawTicketPreview(null);
        onNotify(
          "Nenhum chamado de Implantação Novo Cliente localizado para esta entidade. Preencha manualmente.",
          "warning"
        );
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Falha ao consultar chamado no GLPI.",
        "error"
      );
    } finally {
      setExtracting(false);
    }
  };

  const handleEmailChange = (index: number, value: string) => {
    setEmails((prev) => prev.map((em, i) => (i === index ? value : em)));
  };

  const addEmailSlot = () => {
    setEmails((prev) => [...prev, ""]);
  };

  const removeEmailSlot = (index: number) => {
    setEmails((prev) => (prev.length <= 1 ? [""] : prev.filter((_, i) => i !== index)));
  };

  const handleWhatsappChange = (index: number, value: string) => {
    setWhatsappNumbers((prev) => prev.map((ph, i) => (i === index ? value : ph)));
  };

  const addWhatsappSlot = () => {
    setWhatsappNumbers((prev) => [...prev, ""]);
  };

  const removeWhatsappSlot = (index: number) => {
    setWhatsappNumbers((prev) => (prev.length <= 1 ? [""] : prev.filter((_, i) => i !== index)));
  };

  const handleEdit = (acc: ClientAccount) => {
    setEditingId(acc.id);
    setRegistryClass(acc.registry_class || "Serventia Extrajudicial");
    setHolderName(acc.holder_name);
    setLegalName(acc.legal_name || "");
    setCnsCode(acc.cns_code || "");
    setDocumentNumber(acc.document_number || "");
    setAddress(acc.address || "");
    const padded = [...(acc.emails || [])];
    while (padded.length < 3) padded.push("");
    setEmails(padded);
    const paddedPhones = [...(acc.whatsapp_numbers || [])];
    while (paddedPhones.length < 2) paddedPhones.push("");
    setWhatsappNumbers(paddedPhones);
    setSelectedGlpiEntityId(acc.glpi_entity_id ? String(acc.glpi_entity_id) : "");
    setSourceTicketId(acc.source_ticket_id ?? null);
    setRawTicketPreview(null);

    const linkedClient = clients.find((c) => c.client_account_id === acc.id);
    setLinkedMappingId(linkedClient ? String(linkedClient.id) : "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holderName.trim()) {
      onNotify("Informe o nome do Titular / Oficial Responsável.", "warning");
      return;
    }

    const cleanedEmails = emails
      .map((em) => em.trim().toLowerCase())
      .filter((em) => em.length > 3 && em.includes("@"));

    const cleanedWhatsapp = whatsappNumbers
      .map((ph) => ph.trim())
      .filter((ph) => ph.replace(/\D/g, "").length >= 10);

    const payload = {
      registry_class: registryClass.trim() || "Serventia Extrajudicial",
      holder_name: holderName.trim(),
      legal_name: legalName.trim() || null,
      cns_code: cnsCode.trim() || null,
      document_number: documentNumber.trim() || null,
      address: address.trim() || null,
      emails: cleanedEmails,
      whatsapp_numbers: cleanedWhatsapp,
      glpi_entity_id: selectedGlpiEntityId ? Number(selectedGlpiEntityId) : null,
      source_ticket_id: sourceTicketId,
      client_mapping_id: linkedMappingId ? Number(linkedMappingId) : null,
    };

    setSaving(true);
    try {
      const saved = editingId
        ? await apiFetch<ClientAccount>(`/api/v1/client-accounts/${editingId}`, {
            method: "PUT",
            body: JSON.stringify(payload),
          })
        : await apiFetch<ClientAccount>("/api/v1/client-accounts", {
            method: "POST",
            body: JSON.stringify(payload),
          });

      onAccountSaved(saved, linkedMappingId ? Number(linkedMappingId) : null);
      onNotify(
        editingId
          ? `Cadastro de ${saved.holder_name} atualizado!`
          : `Titular ${saved.holder_name} cadastrado e disponível nos ecossistemas!`,
        "success"
      );
      resetForm();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Erro ao salvar cadastro do titular.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const filteredAccounts = useMemo(() => {
    const term = normalizeSearch(search);
    return clientAccounts.filter((acc) => {
      if (!term) return true;
      const linkedClient = clients.find((c) => c.client_account_id === acc.id);
      const haystack = normalizeSearch(
        `${acc.holder_name} ${acc.registry_class} ${acc.legal_name || ""} ${acc.cns_code || ""} ${
          acc.document_number || ""
        } ${acc.address || ""} ${(acc.emails || []).join(" ")} ${(acc.whatsapp_numbers || []).join(" ")} ${
          linkedClient?.display_name || ""
        }`
      );
      return term.split(/\s+/).every((token) => haystack.includes(token));
    });
  }, [clientAccounts, clients, search]);

  return (
    <motion.div
      key="tab-client-accounts"
      variants={pageTransitionVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="space-y-6 w-full"
    >
      {/* 1. Formulário de Criação / Importação via GLPI */}
      <section className="squircle-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-5 h-5 theme-accent-text shrink-0" />
            <div>
              <h2 className="text-lg font-bold">
                {editingId
                  ? `Editar Cadastro de Titular #${editingId}`
                  : "Cadastro de Titular do Cartório & Conta"}
              </h2>
              <p className="text-xs theme-text-muted">
                Importe automaticamente os dados do chamado de Implantação Novo Cliente no GLPI ou
                preencha manualmente para agilizar o envio dos relatórios.
              </p>
            </div>
          </div>

          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="ui-btn ui-btn-sm ui-btn-secondary"
            >
              <X className="w-3.5 h-3.5" /> Cancelar Edição
            </button>
          )}
        </div>

        {/* Barra de Coleta Automática do Chamado de Implantação GLPI */}
        <div
          className="p-4 rounded-2xl theme-pill grid md:grid-cols-12 gap-3.5 items-end border"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="md:col-span-5">
            <label className="block text-xs font-semibold mb-1.5">
              1. Atrelar ao Ecossistema Mapeado (Opcional)
            </label>
            <AnimatedSelect
              value={linkedMappingId}
              onChange={handleSelectEcosystem}
              placeholder="Selecionar ecossistema existente..."
              options={[
                { value: "", label: "Não vincular agora / Apenas cadastrar" },
                ...clients.map((c) => ({
                  value: String(c.id),
                  label: c.display_name,
                  sublabel: `GLPI Entity #${c.glpi_entity_id}`,
                })),
              ]}
            />
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-semibold mb-1.5">
              2. Entidade GLPI (Busca no Chamado de Implantação)
            </label>
            <AnimatedSelect
              value={selectedGlpiEntityId}
              onChange={setSelectedGlpiEntityId}
              placeholder="Selecione a entidade GLPI..."
              options={
                glpiEntities.length > 0
                  ? glpiEntities.map((ent) => ({
                      value: String(ent.id),
                      label: ent.name,
                      sublabel: `ID #${ent.id}`,
                    }))
                  : clients.map((c) => ({
                      value: String(c.glpi_entity_id),
                      label: c.display_name,
                      sublabel: `ID #${c.glpi_entity_id}`,
                    }))
              }
            />
          </div>

          <div className="md:col-span-3">
            <button
              type="button"
              disabled={!selectedGlpiEntityId || extracting}
              onClick={handleExtractFromGlpi}
              className="w-full ui-btn ui-btn-secondary"
            >
              <DownloadCloud
                className={`w-4 h-4 theme-accent-text ${extracting ? "animate-bounce" : ""}`}
              />
              {extracting ? "Lendo Chamado..." : "Importar do GLPI"}
            </button>
          </div>

          {rawTicketPreview && (
            <div className="md:col-span-12 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono text-emerald-400">
                  Chamado localizado: <strong>#{rawTicketPreview.id}</strong> —{" "}
                  {rawTicketPreview.title}
                </span>
                <button
                  type="button"
                  onClick={() => setShowRawTicket((prev) => !prev)}
                  className="inline-flex items-center gap-1 font-semibold theme-accent-text hover:underline cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {showRawTicket
                    ? "Ocultar descrição do chamado"
                    : "Ver descrição original do chamado"}
                </button>
              </div>

              {showRawTicket && (
                <pre
                  data-lenis-prevent
                  className="mt-2 p-3.5 rounded-xl bg-black/30 border text-[11px] font-mono theme-text-muted max-h-48 overflow-y-auto whitespace-pre-wrap leading-relaxed"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  {rawTicketPreview.text || "Descrição vazia no chamado."}
                </pre>
              )}
            </div>
          )}
        </div>

        {/* Campos Cadastrais Editáveis */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid md:grid-cols-12 gap-4">
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold mb-1.5">Classe do Cartório *</label>
              <AnimatedSelect
                value={registryClass}
                onChange={setRegistryClass}
                searchable={false}
                options={REGISTRY_CLASSES.map((cls) => ({ value: cls, label: cls }))}
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-semibold mb-1.5">
                Titular / Oficial Responsável *
              </label>
              <input
                type="text"
                required
                value={holderName}
                onChange={(e) => setHolderName(e.target.value)}
                placeholder="Nome completo do Tabelião / Oficial Titular"
                className="w-full ui-control"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-semibold mb-1.5">
                Razão Social / Nome Oficial
              </label>
              <input
                type="text"
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                placeholder="Ex: 1º Registro de Imóveis da Comarca..."
                className="w-full ui-control"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold mb-1.5">CNS (Código Nacional)</label>
              <input
                type="text"
                value={cnsCode}
                onChange={(e) => setCnsCode(e.target.value)}
                placeholder="Ex: 08.123-4"
                className="w-full ui-control font-mono"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold mb-1.5">CPF / CNPJ</label>
              <input
                type="text"
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                placeholder="00.000.000/0001-00"
                className="w-full ui-control font-mono"
              />
            </div>

            <div className="md:col-span-6">
              <label className="block text-xs font-semibold mb-1.5">Endereço Completo</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Rua, número, bairro, cidade - UF, CEP"
                className="w-full ui-control"
              />
            </div>
          </div>

          {/* Lista Dinâmica de E-mails */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 theme-accent-text" />
                E-mails do Titular / Serventia (Usados no envio por e-mail)
              </label>
              <button
                type="button"
                onClick={addEmailSlot}
                className="ui-btn ui-btn-sm ui-btn-secondary"
              >
                <Plus className="w-3.5 h-3.5 theme-accent-text" />
                Adicionar outro e-mail
              </button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {emails.map((emailVal, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="email"
                    value={emailVal}
                    onChange={(e) => handleEmailChange(idx, e.target.value)}
                    placeholder={`E-mail ${idx + 1}${idx === 0 ? " (Principal)" : " (Opcional)"}`}
                    className="w-full ui-control"
                  />
                  {emails.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeEmailSlot(idx)}
                      className="h-10 w-10 shrink-0 rounded-xl theme-pill flex items-center justify-center text-red-400 hover:bg-red-500/15 cursor-pointer"
                      title={`Remover E-mail ${idx + 1}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Lista Dinâmica de Números de WhatsApp (Digisac) */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-emerald-500" />
                Números de WhatsApp do Titular / Responsável (Usados nos envios via Digisac)
              </label>
              <button
                type="button"
                onClick={addWhatsappSlot}
                className="ui-btn ui-btn-sm ui-btn-secondary"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-500" />
                Adicionar outro WhatsApp
              </button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {whatsappNumbers.map((phoneVal, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={phoneVal}
                    onChange={(e) => handleWhatsappChange(idx, e.target.value)}
                    placeholder={`WhatsApp ${idx + 1}: (41) 99988-7766`}
                    className="w-full ui-control font-mono"
                  />
                  {whatsappNumbers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeWhatsappSlot(idx)}
                      className="h-10 w-10 shrink-0 rounded-xl theme-pill flex items-center justify-center text-red-400 hover:bg-red-500/15 cursor-pointer"
                      title={`Remover WhatsApp ${idx + 1}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div
            className="pt-3 border-t flex justify-end gap-2.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <button type="submit" disabled={saving} className="ui-btn theme-accent-bg">
              <Save className="w-4 h-4" />
              {saving
                ? "Salvando..."
                : editingId
                  ? "Atualizar Titular & Vínculo"
                  : "Salvar Titular & Vincular"}
            </button>
          </div>
        </form>
      </section>

      {/* 2. Base de Titulares Cadastrados */}
      <section className="squircle-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 theme-accent-text" />
            <h3 className="text-lg font-bold">
              Titulares &amp; Contas Cadastradas ({filteredAccounts.length})
            </h3>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 theme-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar titular, CNS, WhatsApp, e-mail..."
              className="ui-control !pl-10 w-full"
            />
          </div>
        </div>

        {filteredAccounts.length === 0 ? (
          <p className="text-xs theme-text-muted py-6 text-center">
            Nenhum cadastro de titular encontrado ainda.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredAccounts.map((acc) => {
              const linkedClient = clients.find((c) => c.client_account_id === acc.id);
              return (
                <article
                  key={acc.id}
                  className="p-4 rounded-2xl theme-pill interactive-card flex flex-col justify-between gap-3.5"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-mono uppercase tracking-wider theme-accent-text font-bold">
                          {acc.registry_class}
                        </span>
                        <h4 className="text-sm font-bold leading-snug">{acc.holder_name}</h4>
                      </div>
                      {acc.cns_code && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 font-mono text-[10px] font-bold shrink-0">
                          CNS {acc.cns_code}
                        </span>
                      )}
                    </div>

                    {acc.legal_name && (
                      <div className="text-xs font-medium opacity-90">{acc.legal_name}</div>
                    )}

                    <div className="space-y-1 text-[11px] font-mono theme-text-muted">
                      {acc.document_number && <div>CPF/CNPJ: {acc.document_number}</div>}
                      {acc.address && <div className="line-clamp-2">Endereço: {acc.address}</div>}
                    </div>

                    {acc.whatsapp_numbers && acc.whatsapp_numbers.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {acc.whatsapp_numbers.map((ph) => (
                          <span
                            key={ph}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-mono"
                          >
                            <Smartphone className="w-2.5 h-2.5" />
                            {ph}
                          </span>
                        ))}
                      </div>
                    )}

                    {acc.emails && acc.emails.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {acc.emails.map((em) => (
                          <span
                            key={em}
                            className="px-2 py-0.5 rounded-lg bg-black/20 border text-[10px] font-mono"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            {em}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div
                    className="pt-3 border-t flex items-center justify-between gap-2"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div className="min-w-0 text-[11px] font-mono truncate">
                      {linkedClient ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 truncate">
                          <Link2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{linkedClient.display_name}</span>
                        </span>
                      ) : (
                        <span className="theme-text-muted">Sem ecossistema atrelado</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {linkedClient && (
                        <button
                          type="button"
                          onClick={() => onSendToAccount(String(linkedClient.id))}
                          className="ui-btn ui-btn-sm theme-accent-bg px-2.5"
                          title="Agendar/Enviar relatório para este titular"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleEdit(acc)}
                        className="ui-btn ui-btn-sm ui-btn-secondary px-2"
                        title="Editar titular"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAccount(acc)}
                        className="ui-btn ui-btn-sm ui-btn-secondary px-2 hover:bg-red-500/20 text-red-500"
                        title="Excluir titular"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </motion.div>
  );
}