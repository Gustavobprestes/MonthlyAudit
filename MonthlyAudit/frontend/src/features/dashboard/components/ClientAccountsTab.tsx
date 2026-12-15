import { Fragment, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Building2,
  ChevronDown,
  DownloadCloud,
  FileText,
  Filter,
  Landmark,
  LayoutGrid,
  Link2,
  List,
  Loader2,
  Mail,
  Pencil,
  Plus,
  RotateCcw,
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
  JusticaAbertaDetail,
  JusticaAbertaSearchItem,
  JusticaAbertaSearchResponse,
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

type ImportSourceTab = "cnj" | "glpi";
type ViewMode = "list" | "cards";
type StatusFilter =
  | "all"
  | "linked"
  | "unlinked"
  | "missing_whatsapp"
  | "missing_email"
  | "missing_document"
  | "missing_cns"
  | "incomplete";
type SortOption = "name_asc" | "class_asc" | "type_asc" | "recent";

const REGISTRY_CLASSES = [
  "Classe 1",
  "Classe 2",
  "Classe 3",
  "Não se aplica (Corporativo)",
];

const REGISTRY_TYPES = [
  "Registro de Imóveis",
  "Notas",
  "Protesto",
  "Registro Civil (RCPN)",
  "Títulos e Documentos (RTD/RCPJ)",
  "Notas / Protesto",
  "Notas / Registro Civil (RCPN)",
  "Distribuidor",
  "Serventia Extrajudicial",
  "Corporativo / Empresa",
];

const UF_OPTIONS = [
  { value: "", label: "Todas UFs" },
  { value: "PR", label: "PR" },
  { value: "SC", label: "SC" },
  { value: "RS", label: "RS" },
  { value: "SP", label: "SP" },
  { value: "MG", label: "MG" },
  { value: "RJ", label: "RJ" },
  { value: "AC", label: "AC" },
  { value: "AL", label: "AL" },
  { value: "AP", label: "AP" },
  { value: "AM", label: "AM" },
  { value: "BA", label: "BA" },
  { value: "CE", label: "CE" },
  { value: "DF", label: "DF" },
  { value: "ES", label: "ES" },
  { value: "GO", label: "GO" },
  { value: "MA", label: "MA" },
  { value: "MT", label: "MT" },
  { value: "MS", label: "MS" },
  { value: "PA", label: "PA" },
  { value: "PB", label: "PB" },
  { value: "PE", label: "PE" },
  { value: "PI", label: "PI" },
  { value: "RN", label: "RN" },
  { value: "RO", label: "RO" },
  { value: "RR", label: "RR" },
  { value: "SE", label: "SE" },
  { value: "TO", label: "TO" },
];

const STATUS_FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Qualquer situação" },
  { value: "linked", label: "Com cliente vinculado" },
  { value: "unlinked", label: "Sem cliente vinculado" },
  { value: "incomplete", label: "Com dados faltando" },
  { value: "missing_whatsapp", label: "Sem WhatsApp" },
  { value: "missing_email", label: "Sem E-mail" },
  { value: "missing_document", label: "Sem CPF/CNPJ" },
  { value: "missing_cns", label: "Sem CNS" },
];

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "name_asc", label: "Titular (A–Z)" },
  { value: "class_asc", label: "Classe CNJ" },
  { value: "type_asc", label: "Tipo do cartório" },
  { value: "recent", label: "Mais recentes" },
];

const BRL_FORMATTER = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function isCanonicalClass(value: string | null | undefined): boolean {
  if (!value) return false;
  return REGISTRY_CLASSES.includes(value.trim());
}

function resolveDisplayClassAndType(acc: ClientAccount): {
  displayClass: string | null;
  displayType: string | null;
} {
  if (acc.registry_type && acc.registry_type.trim()) {
    return {
      displayClass: acc.registry_class || null,
      displayType: acc.registry_type.trim(),
    };
  }
  if (isCanonicalClass(acc.registry_class)) {
    return { displayClass: acc.registry_class, displayType: null };
  }
  return {
    displayClass: null,
    displayType: acc.registry_class || null,
  };
}

function isCorporateAccount(acc: ClientAccount): boolean {
  const { displayClass, displayType } = resolveDisplayClassAndType(acc);
  return (
    displayClass === "Não se aplica (Corporativo)" ||
    displayType === "Corporativo / Empresa"
  );
}

function getPendingFlags(acc: ClientAccount, linkedClient?: ClientMapping): string[] {
  const flags: string[] = [];
  if (!linkedClient) flags.push("Sem cliente");
  if (!acc.emails || acc.emails.length === 0) flags.push("Sem e-mail");
  if (!acc.whatsapp_numbers || acc.whatsapp_numbers.length === 0) flags.push("Sem WhatsApp");
  if (!acc.document_number?.trim()) flags.push("Sem CPF/CNPJ");
  if (!isCorporateAccount(acc) && !acc.cns_code?.trim()) flags.push("Sem CNS");
  return flags;
}

function matchesStatusFilter(
  acc: ClientAccount,
  linkedClient: ClientMapping | undefined,
  filter: StatusFilter
): boolean {
  switch (filter) {
    case "all":
      return true;
    case "linked":
      return Boolean(linkedClient);
    case "unlinked":
      return !linkedClient;
    case "missing_whatsapp":
      return !acc.whatsapp_numbers || acc.whatsapp_numbers.length === 0;
    case "missing_email":
      return !acc.emails || acc.emails.length === 0;
    case "missing_document":
      return !acc.document_number?.trim();
    case "missing_cns":
      return !isCorporateAccount(acc) && !acc.cns_code?.trim();
    case "incomplete":
      return getPendingFlags(acc, linkedClient).length > 0;
  }
}

function mergeSlotList(existing: string[], incoming: string[], minSlots: number): string[] {
  const merged = [...existing.map((item) => item.trim()).filter(Boolean)];
  for (const val of incoming) {
    const clean = val.trim();
    if (!clean) continue;
    const alreadyExists = merged.some(
      (item) => item.toLowerCase() === clean.toLowerCase()
    );
    if (!alreadyExists) merged.push(clean);
  }
  while (merged.length < minSlots) merged.push("");
  return merged;
}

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
  const [formOpen, setFormOpen] = useState(false);
  const [importTab, setImportTab] = useState<ImportSourceTab>("cnj");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [expandedAccountId, setExpandedAccountId] = useState<number | null>(null);

  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("name_asc");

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

  const [cnjQuery, setCnjQuery] = useState("");
  const [cnjUf, setCnjUf] = useState("PR");
  const [cnjSearching, setCnjSearching] = useState(false);
  const [cnjLoadingCns, setCnjLoadingCns] = useState<string | null>(null);
  const [cnjResults, setCnjResults] = useState<JusticaAbertaSearchItem[]>([]);
  const [cnjSearchTotal, setCnjSearchTotal] = useState<number | null>(null);
  const [cnjRevenueContext, setCnjRevenueContext] = useState<JusticaAbertaDetail | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [linkedMappingId, setLinkedMappingId] = useState<string>("");
  const [registryClass, setRegistryClass] = useState<string>("Classe 1");
  const [registryType, setRegistryType] = useState<string>("Registro de Imóveis");
  const [holderName, setHolderName] = useState<string>("");
  const [legalName, setLegalName] = useState<string>("");
  const [cnsCode, setCnsCode] = useState<string>("");
  const [documentNumber, setDocumentNumber] = useState<string>("");
  const [address, setAddress] = useState<string>("");
  const [emails, setEmails] = useState<string[]>(["", ""]);
  const [whatsappNumbers, setWhatsappNumbers] = useState<string[]>(["", ""]);
  const [sourceTicketId, setSourceTicketId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<{ glpi_entities: { id: number; name: string; completename?: string }[] }>(
      "/api/v1/integrations/discover"
    )
      .then((res) => setGlpiEntities(res.glpi_entities || []))
      .catch(() => {});
  }, []);

  const linkedClientByAccountId = useMemo(() => {
    const map = new Map<number, ClientMapping>();
    for (const client of clients) {
      if (client.client_account_id) {
        map.set(client.client_account_id, client);
      }
    }
    return map;
  }, [clients]);

  const registryTypeOptions = useMemo(() => {
    const base = REGISTRY_TYPES.map((item) => ({ value: item, label: item }));
    if (registryType && !REGISTRY_TYPES.includes(registryType)) {
      return [{ value: registryType, label: registryType }, ...base];
    }
    return base;
  }, [registryType]);

  const filterTypeOptions = useMemo(() => {
    const uniqueTypes = new Set<string>(REGISTRY_TYPES);
    for (const acc of clientAccounts) {
      const { displayType } = resolveDisplayClassAndType(acc);
      if (displayType) uniqueTypes.add(displayType);
    }
    return [
      { value: "all", label: "Todos os tipos" },
      ...Array.from(uniqueTypes)
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
        .map((item) => ({ value: item, label: item })),
    ];
  }, [clientAccounts]);

  const summaryCounts = useMemo(() => {
    let class1 = 0;
    let class2 = 0;
    let class3 = 0;
    let unlinked = 0;
    let incomplete = 0;

    for (const acc of clientAccounts) {
      const { displayClass } = resolveDisplayClassAndType(acc);
      if (displayClass === "Classe 1") class1++;
      else if (displayClass === "Classe 2") class2++;
      else if (displayClass === "Classe 3") class3++;

      const linked = linkedClientByAccountId.get(acc.id);
      if (!linked) unlinked++;
      if (getPendingFlags(acc, linked).length > 0) incomplete++;
    }

    return {
      total: clientAccounts.length,
      class1,
      class2,
      class3,
      unlinked,
      incomplete,
    };
  }, [clientAccounts, linkedClientByAccountId]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    classFilter !== "all" ||
    typeFilter !== "all" ||
    statusFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setClassFilter("all");
    setTypeFilter("all");
    setStatusFilter("all");
  };

  const resetForm = (closePanel = false) => {
    setEditingId(null);
    setLinkedMappingId("");
    setSelectedGlpiEntityId("");
    setRegistryClass("Classe 1");
    setRegistryType("Registro de Imóveis");
    setHolderName("");
    setLegalName("");
    setCnsCode("");
    setDocumentNumber("");
    setAddress("");
    setEmails(["", ""]);
    setWhatsappNumbers(["", ""]);
    setSourceTicketId(null);
    setRawTicketPreview(null);
    setShowRawTicket(false);
    setCnjRevenueContext(null);
    setCnjResults([]);
    setCnjSearchTotal(null);
    setCnjQuery("");
    if (closePanel) setFormOpen(false);
  };

  useEffect(() => {
    if (!preselectedClient) return;
    resetForm(false);
    setFormOpen(true);
    setImportTab("glpi");
    setLinkedMappingId(String(preselectedClient.id));
    setSelectedGlpiEntityId(String(preselectedClient.glpi_entity_id));
    setLegalName(preselectedClient.display_name);
    onClearPreselectedClient?.();
  }, [preselectedClient]);

  const handleOpenNewForm = () => {
    if (formOpen && !editingId) {
      setFormOpen(false);
      return;
    }
    resetForm(false);
    setImportTab("cnj");
    setFormOpen(true);
  };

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

  const applyJusticaAbertaDetail = (detail: JusticaAbertaDetail) => {
    if (detail.registry_class) setRegistryClass(detail.registry_class);
    if (detail.registry_type) setRegistryType(detail.registry_type);
    if (detail.holder_name) setHolderName(detail.holder_name);
    if (detail.legal_name) setLegalName(detail.legal_name);
    if (detail.cns_code) setCnsCode(detail.cns_code);
    if (detail.address) setAddress(detail.address);

    if (detail.emails.length > 0) {
      setEmails((prev) => mergeSlotList(prev, detail.emails, 2));
    }
    if (detail.phones.length > 0) {
      setWhatsappNumbers((prev) => mergeSlotList(prev, detail.phones, 2));
    }

    setCnjRevenueContext(detail);
    setCnjResults([]);
    setCnjSearchTotal(null);

    const classLabel = detail.registry_class
      ? `${detail.registry_class} (${detail.registry_type})`
      : detail.registry_type;

    onNotify(
      `Dados preenchidos pelo Justiça Aberta (CNS ${detail.cns_code}) — ${classLabel}.`,
      "success"
    );
  };

  const handleSelectCnjServentia = async (cns: string) => {
    setCnjLoadingCns(cns);
    try {
      const detail = await apiFetch<JusticaAbertaDetail>(
        `/api/v1/justica-aberta/cns/${encodeURIComponent(cns)}`
      );
      applyJusticaAbertaDetail(detail);
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : "Não conseguimos carregar os dados desse cartório no Justiça Aberta.",
        "error"
      );
    } finally {
      setCnjLoadingCns(null);
    }
  };

  const handleSearchJusticaAberta = async () => {
    const cleanQuery = cnjQuery.trim();
    if (cleanQuery.length < 2) {
      onNotify("Digite o CNS (ex.: 060772), o nome do cartório ou a cidade.", "warning");
      return;
    }

    const digitsOnly = cleanQuery.replace(/\D/g, "");
    const isDirectCns =
      digitsOnly.length >= 4 &&
      digitsOnly.length <= 6 &&
      /^[\d.\-\s/]+$/.test(cleanQuery);

    if (isDirectCns) {
      await handleSelectCnjServentia(digitsOnly);
      return;
    }

    setCnjSearching(true);
    setCnjResults([]);
    setCnjSearchTotal(null);
    try {
      const params = new URLSearchParams({ q: cleanQuery, per_page: "12" });
      if (cnjUf) params.set("uf", cnjUf);

      const res = await apiFetch<JusticaAbertaSearchResponse>(
        `/api/v1/justica-aberta/search?${params.toString()}`
      );
      setCnjResults(res.items || []);
      setCnjSearchTotal(res.total);

      if (!res.items || res.items.length === 0) {
        onNotify(
          "Nenhum cartório encontrado no Justiça Aberta. Tente mudar a UF ou buscar pelo CNS.",
          "warning"
        );
      } else if (res.items.length === 1) {
        await handleSelectCnjServentia(res.items[0].cns);
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Não foi possível consultar o Justiça Aberta agora.",
        "error"
      );
    } finally {
      setCnjSearching(false);
    }
  };

  const handleExtractFromGlpi = async () => {
    if (!selectedGlpiEntityId) {
      onNotify("Escolha um cliente do GLPI para puxar o chamado.", "warning");
      return;
    }
    setExtracting(true);
    try {
      const data = await apiFetch<GlpiHolderExtraction>(
        `/api/v1/glpi/extract-holder/${selectedGlpiEntityId}`
      );

      if (data.registry_class) {
        if (isCanonicalClass(data.registry_class)) {
          setRegistryClass(data.registry_class);
        } else {
          setRegistryType(data.registry_class);
        }
      }
      if (data.registry_type) setRegistryType(data.registry_type);
      if (data.holder_name) setHolderName(data.holder_name);
      if (data.legal_name) setLegalName(data.legal_name);
      if (data.cns_code) setCnsCode(data.cns_code);
      if (data.document_number) setDocumentNumber(data.document_number);
      if (data.address) setAddress(data.address);
      if (data.emails && data.emails.length > 0) {
        setEmails((prev) => mergeSlotList(prev, data.emails, 2));
      }
      if (data.phones && data.phones.length > 0) {
        setWhatsappNumbers((prev) => mergeSlotList(prev, data.phones || [], 2));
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
          `Dados puxados do chamado #${data.ticket_id}! Confira e ajuste o que precisar.`,
          "success"
        );
      } else {
        setRawTicketPreview(null);
        onNotify(
          "Não achamos chamado de implantação para esse cliente. Use a aba Justiça Aberta (CNJ) ou preencha abaixo.",
          "warning"
        );
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Não foi possível ler o chamado no GLPI.",
        "error"
      );
    } finally {
      setExtracting(false);
    }
  };

  const handleEmailChange = (index: number, value: string) => {
    setEmails((prev) => prev.map((em, i) => (i === index ? value : em)));
  };

  const addEmailSlot = () => setEmails((prev) => [...prev, ""]);

  const removeEmailSlot = (index: number) => {
    setEmails((prev) => (prev.length <= 1 ? [""] : prev.filter((_, i) => i !== index)));
  };

  const handleWhatsappChange = (index: number, value: string) => {
    setWhatsappNumbers((prev) => prev.map((ph, i) => (i === index ? value : ph)));
  };

  const addWhatsappSlot = () => setWhatsappNumbers((prev) => [...prev, ""]);

  const removeWhatsappSlot = (index: number) => {
    setWhatsappNumbers((prev) =>
      prev.length <= 1 ? [""] : prev.filter((_, i) => i !== index)
    );
  };

  const handleEdit = (acc: ClientAccount) => {
    const { displayClass, displayType } = resolveDisplayClassAndType(acc);
    setEditingId(acc.id);
    setRegistryClass(displayClass || "Classe 1");
    setRegistryType(displayType || "Serventia Extrajudicial");
    setHolderName(acc.holder_name);
    setLegalName(acc.legal_name || "");
    setCnsCode(acc.cns_code || "");
    setDocumentNumber(acc.document_number || "");
    setAddress(acc.address || "");
    const padded = [...(acc.emails || [])];
    while (padded.length < 2) padded.push("");
    setEmails(padded);
    const paddedPhones = [...(acc.whatsapp_numbers || [])];
    while (paddedPhones.length < 2) paddedPhones.push("");
    setWhatsappNumbers(paddedPhones);
    setSelectedGlpiEntityId(acc.glpi_entity_id ? String(acc.glpi_entity_id) : "");
    setSourceTicketId(acc.source_ticket_id ?? null);
    setRawTicketPreview(null);
    setCnjRevenueContext(null);
    setCnjResults([]);
    setCnjSearchTotal(null);

    const linkedClient = linkedClientByAccountId.get(acc.id);
    setLinkedMappingId(linkedClient ? String(linkedClient.id) : "");
    setFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holderName.trim()) {
      onNotify("Digite o nome do titular ou responsável.", "warning");
      return;
    }

    const cleanedEmails = emails
      .map((em) => em.trim().toLowerCase())
      .filter((em) => em.length > 3 && em.includes("@"));

    const cleanedWhatsapp = whatsappNumbers
      .map((ph) => ph.trim())
      .filter((ph) => ph.replace(/\D/g, "").length >= 10);

    const payload = {
      registry_class: registryClass.trim() || "Classe 1",
      registry_type: registryType.trim() || null,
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
          : `Titular ${saved.holder_name} salvo!`,
        "success"
      );
      resetForm(true);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Não foi possível salvar o cadastro do titular.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const filteredAccounts = useMemo(() => {
    const term = normalizeSearch(search);

    const list = clientAccounts.filter((acc) => {
      const linkedClient = linkedClientByAccountId.get(acc.id);
      const { displayClass, displayType } = resolveDisplayClassAndType(acc);

      if (classFilter === "__none__" && displayClass !== null) return false;
      if (classFilter !== "all" && classFilter !== "__none__" && displayClass !== classFilter) {
        return false;
      }

      if (typeFilter !== "all" && displayType !== typeFilter) return false;

      if (!matchesStatusFilter(acc, linkedClient, statusFilter)) return false;

      if (!term) return true;
      const haystack = normalizeSearch(
        `${acc.holder_name} ${displayClass || ""} ${displayType || ""} ${
          acc.legal_name || ""
        } ${acc.cns_code || ""} ${acc.document_number || ""} ${acc.address || ""} ${(
          acc.emails || []
        ).join(" ")} ${(acc.whatsapp_numbers || []).join(" ")} ${
          linkedClient?.display_name || ""
        }`
      );
      return term.split(/\s+/).every((token) => haystack.includes(token));
    });

    return [...list].sort((a, b) => {
      if (sortBy === "class_asc") {
        const clsA = resolveDisplayClassAndType(a).displayClass || "ZZZ";
        const clsB = resolveDisplayClassAndType(b).displayClass || "ZZZ";
        const diff = clsA.localeCompare(clsB, "pt-BR");
        return diff !== 0 ? diff : a.holder_name.localeCompare(b.holder_name, "pt-BR");
      }
      if (sortBy === "type_asc") {
        const typeA = resolveDisplayClassAndType(a).displayType || "ZZZ";
        const typeB = resolveDisplayClassAndType(b).displayType || "ZZZ";
        const diff = typeA.localeCompare(typeB, "pt-BR");
        return diff !== 0 ? diff : a.holder_name.localeCompare(b.holder_name, "pt-BR");
      }
      if (sortBy === "recent") {
        return b.id - a.id;
      }
      return a.holder_name.localeCompare(b.holder_name, "pt-BR");
    });
  }, [
    clientAccounts,
    linkedClientByAccountId,
    search,
    classFilter,
    typeFilter,
    statusFilter,
    sortBy,
  ]);

  return (
    <motion.div
      key="tab-client-accounts"
      variants={pageTransitionVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="space-y-5 w-full"
    >
      {/* 1. Cabeçalho Compacto + Resumo Clicável + Botão Novo Titular */}
      <section className="squircle-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-5 h-5 theme-accent-text shrink-0" />
            <div>
              <h2 className="text-lg font-bold">Titulares</h2>
              <p className="text-xs theme-text-muted">
                Cadastre titulares, consulte dados direto no Justiça Aberta (CNJ) e mantenha os
                contatos de envio em dia.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenNewForm}
            className={`ui-btn ${formOpen && !editingId ? "ui-btn-secondary" : "theme-accent-bg"}`}
          >
            {formOpen && !editingId ? (
              <>
                <X className="w-4 h-4" /> Fechar
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" /> Novo titular
              </>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={clearFilters}
            aria-pressed={!hasActiveFilters}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer tabular-nums-strict ${
              !hasActiveFilters
                ? "theme-accent-bg border-transparent"
                : "theme-pill hover:bg-[var(--bg-hover)]"
            }`}
            style={{ borderColor: !hasActiveFilters ? undefined : "var(--border-subtle)" }}
          >
            Todos ({summaryCounts.total})
          </button>

          {(
            [
              { key: "Classe 1", count: summaryCounts.class1 },
              { key: "Classe 2", count: summaryCounts.class2 },
              { key: "Classe 3", count: summaryCounts.class3 },
            ] as const
          ).map((item) => {
            const active = classFilter === item.key && statusFilter === "all";
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setStatusFilter("all");
                  setClassFilter((prev) => (prev === item.key ? "all" : item.key));
                }}
                aria-pressed={active}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer tabular-nums-strict ${
                  active
                    ? "theme-accent-bg border-transparent"
                    : "theme-pill hover:bg-[var(--bg-hover)]"
                }`}
                style={{ borderColor: active ? undefined : "var(--border-subtle)" }}
              >
                {item.key} ({item.count})
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setClassFilter("all");
              setStatusFilter((prev) => (prev === "unlinked" ? "all" : "unlinked"));
            }}
            aria-pressed={statusFilter === "unlinked"}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer tabular-nums-strict ${
              statusFilter === "unlinked"
                ? "theme-accent-bg border-transparent"
                : "theme-pill hover:bg-[var(--bg-hover)]"
            }`}
            style={{
              borderColor: statusFilter === "unlinked" ? undefined : "var(--border-subtle)",
            }}
          >
            Sem cliente ({summaryCounts.unlinked})
          </button>

          {summaryCounts.incomplete > 0 && (
            <button
              type="button"
              onClick={() => {
                setClassFilter("all");
                setStatusFilter((prev) => (prev === "incomplete" ? "all" : "incomplete"));
              }}
              aria-pressed={statusFilter === "incomplete"}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer tabular-nums-strict inline-flex items-center gap-1.5 ${
                statusFilter === "incomplete"
                  ? "theme-accent-bg border-transparent"
                  : "theme-pill hover:bg-[var(--bg-hover)]"
              }`}
              style={{
                borderColor: statusFilter === "incomplete" ? undefined : "var(--border-subtle)",
              }}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              Com pendências ({summaryCounts.incomplete})
            </button>
          )}
        </div>
      </section>

      {/* 2. Formulário Recolhível de Cadastro / Edição */}
      <AnimatePresence initial={false}>
        {formOpen && (
          <motion.section
            key="holder-form-panel"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="squircle-card p-5 sm:p-6 space-y-5 relative z-30"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 theme-accent-text shrink-0" />
                <h3 className="text-base font-bold">
                  {editingId ? `Editar titular #${editingId}` : "Novo titular"}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => resetForm(true)}
                className="ui-btn ui-btn-sm ui-btn-secondary"
              >
                <X className="w-3.5 h-3.5" />
                {editingId ? "Cancelar" : "Fechar"}
              </button>
            </div>

            {/* Preenchimento Automático (CNJ ou GLPI) */}
            <div
              className="p-4 rounded-2xl theme-pill space-y-3.5 border"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className="inline-flex p-1 rounded-xl border gap-1"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface-strong)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setImportTab("cnj")}
                    aria-pressed={importTab === "cnj"}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                      importTab === "cnj"
                        ? "theme-accent-bg"
                        : "theme-text-muted hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Landmark className="w-3.5 h-3.5" />
                    Justiça Aberta (CNJ)
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportTab("glpi")}
                    aria-pressed={importTab === "glpi"}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                      importTab === "glpi"
                        ? "theme-accent-bg"
                        : "theme-text-muted hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <DownloadCloud className="w-3.5 h-3.5" />
                    Chamado do GLPI
                  </button>
                </div>

                <span className="text-[11px] font-mono theme-text-muted">
                  {importTab === "cnj"
                    ? "Puxa titular, tipo, classe CNJ, endereço e contatos direto do portal do CNJ"
                    : "Lê os dados do chamado de implantação do cliente no GLPI"}
                </span>
              </div>

              {importTab === "cnj" ? (
                <div className="space-y-3">
                  <div className="grid md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-semibold mb-1 theme-text-muted">
                        UF
                      </label>
                      <AnimatedSelect
                        value={cnjUf}
                        onChange={setCnjUf}
                        searchable={false}
                        options={UF_OPTIONS}
                      />
                    </div>

                    <div className="md:col-span-7">
                      <label className="block text-[11px] font-semibold mb-1 theme-text-muted">
                        CNS, nome do cartório ou cidade
                      </label>
                      <div className="relative">
                        <Search className="w-4 h-4 theme-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={cnjQuery}
                          onChange={(e) => setCnjQuery(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleSearchJusticaAberta();
                            }
                          }}
                          placeholder="Ex.: 060772, Distrital do Tatuquara ou Curitiba"
                          className="w-full ui-control !pl-10"
                        />
                      </div>
                    </div>

                    <div className="md:col-span-3">
                      <button
                        type="button"
                        disabled={
                          cnjSearching || Boolean(cnjLoadingCns) || cnjQuery.trim().length < 2
                        }
                        onClick={handleSearchJusticaAberta}
                        className="w-full ui-btn ui-btn-secondary"
                      >
                        {cnjSearching || cnjLoadingCns ? (
                          <Loader2 className="w-4 h-4 animate-spin theme-accent-text" />
                        ) : (
                          <Landmark className="w-4 h-4 theme-accent-text" />
                        )}
                        {cnjSearching || cnjLoadingCns ? "Buscando..." : "Buscar no CNJ"}
                      </button>
                    </div>
                  </div>

                  {cnjResults.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-mono theme-text-muted">
                        <span>
                          {cnjSearchTotal ?? cnjResults.length} cartório(s) encontrado(s) — clique
                          para preencher:
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCnjResults([]);
                            setCnjSearchTotal(null);
                          }}
                          className="hover:underline cursor-pointer"
                        >
                          Fechar lista
                        </button>
                      </div>

                      <div
                        data-lenis-prevent
                        className="grid sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1"
                      >
                        {cnjResults.map((item) => {
                          const busy = cnjLoadingCns === item.cns;
                          return (
                            <button
                              key={item.cns}
                              type="button"
                              disabled={Boolean(cnjLoadingCns)}
                              onClick={() => handleSelectCnjServentia(item.cns)}
                              className="p-2.5 rounded-xl border text-left hover:bg-[var(--bg-hover)] transition cursor-pointer flex items-start justify-between gap-2"
                              style={{
                                borderColor: "var(--border-subtle)",
                                backgroundColor: "var(--bg-surface-strong)",
                              }}
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[10px] font-mono font-bold text-emerald-400 tabular-nums-strict">
                                    CNS {item.cns_formatted}
                                  </span>
                                  <span className="text-[10px] font-mono theme-accent-text font-semibold truncate">
                                    {item.registry_type}
                                  </span>
                                </div>
                                <div className="text-xs font-bold truncate">
                                  {item.denominacao_fantasia || item.denominacao_padrao}
                                </div>
                                <div className="text-[11px] theme-text-muted truncate">
                                  {item.cidade} - {item.uf}
                                  {item.holder_name ? ` • ${item.holder_name}` : ""}
                                </div>
                              </div>
                              {busy && (
                                <Loader2 className="w-4 h-4 animate-spin theme-accent-text shrink-0 mt-1" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {cnjRevenueContext && (
                    <div
                      className="p-3 rounded-xl border space-y-2 text-xs"
                      style={{
                        borderColor: "var(--border-strong)",
                        backgroundColor: "var(--bg-surface-strong)",
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 font-mono text-[10px] font-bold tabular-nums-strict">
                            CNS {cnjRevenueContext.cns_code}
                          </span>
                          {cnjRevenueContext.registry_class && (
                            <span className="px-2 py-0.5 rounded-md theme-accent-bg font-mono text-[10px] font-bold">
                              {cnjRevenueContext.registry_class}
                            </span>
                          )}
                          <span className="font-semibold">{cnjRevenueContext.registry_type}</span>
                        </div>

                        {cnjRevenueContext.semestral_average !== null && (
                          <span className="font-mono font-bold tabular-nums-strict theme-accent-text">
                            Média semestral:{" "}
                            {BRL_FORMATTER.format(cnjRevenueContext.semestral_average)}
                          </span>
                        )}
                      </div>

                      {cnjRevenueContext.revenue_periods.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {cnjRevenueContext.revenue_periods.map((rev) => (
                            <span
                              key={rev.periodo}
                              className="px-2 py-0.5 rounded-lg theme-pill font-mono text-[10px] tabular-nums-strict"
                            >
                              {rev.periodo}:{" "}
                              <strong>{BRL_FORMATTER.format(rev.arrecadacao)}</strong>
                            </span>
                          ))}
                        </div>
                      )}

                      {cnjRevenueContext.borderline_warning && (
                        <div className="flex items-start gap-2 p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-400">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{cnjRevenueContext.borderline_warning}</span>
                        </div>
                      )}

                      {cnjRevenueContext.phones.length > 0 &&
                        !cnjRevenueContext.phone_is_mobile && (
                          <div className="text-[11px] theme-text-muted">
                            O telefone do CNJ parece ser fixo ({cnjRevenueContext.phones[0]}).
                            Confira antes de usar no WhatsApp.
                          </div>
                        )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-9">
                      <label className="block text-[11px] font-semibold mb-1 theme-text-muted">
                        Cliente no GLPI
                      </label>
                      <AnimatedSelect
                        value={selectedGlpiEntityId}
                        onChange={setSelectedGlpiEntityId}
                        placeholder="Escolha a entidade do GLPI..."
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
                          className={`w-4 h-4 theme-accent-text ${
                            extracting ? "animate-bounce" : ""
                          }`}
                        />
                        {extracting ? "Importando..." : "Puxar do GLPI"}
                      </button>
                    </div>
                  </div>

                  {rawTicketPreview && (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-emerald-400">
                          Chamado <strong>#{rawTicketPreview.id}</strong> —{" "}
                          {rawTicketPreview.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowRawTicket((prev) => !prev)}
                          className="inline-flex items-center gap-1 font-semibold theme-accent-text hover:underline cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          {showRawTicket ? "Esconder texto original" : "Ver texto original"}
                        </button>
                      </div>
                      {showRawTicket && (
                        <pre
                          data-lenis-prevent
                          className="p-3 rounded-xl bg-black/25 border text-[11px] font-mono theme-text-muted max-h-44 overflow-y-auto whitespace-pre-wrap"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          {rawTicketPreview.text || "Esse chamado não tem descrição."}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Campos Cadastrais */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid md:grid-cols-12 gap-3.5">
                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold mb-1.5">
                    Vincular a um cliente (opcional)
                  </label>
                  <AnimatedSelect
                    value={linkedMappingId}
                    onChange={handleSelectEcosystem}
                    placeholder="Escolha um cliente..."
                    options={[
                      { value: "", label: "Vincular depois" },
                      ...clients.map((c) => ({
                        value: String(c.id),
                        label: c.display_name,
                        sublabel: `GLPI #${c.glpi_entity_id}`,
                      })),
                    ]}
                  />
                </div>

                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold mb-1.5">Classe CNJ *</label>
                  <AnimatedSelect
                    value={registryClass}
                    onChange={setRegistryClass}
                    searchable={false}
                    options={REGISTRY_CLASSES.map((cls) => ({ value: cls, label: cls }))}
                  />
                </div>

                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold mb-1.5">Tipo do cartório *</label>
                  <AnimatedSelect
                    value={registryType}
                    onChange={setRegistryType}
                    searchable={false}
                    options={registryTypeOptions}
                  />
                </div>

                <div className="md:col-span-6">
                  <label className="block text-xs font-semibold mb-1.5">Nome do titular *</label>
                  <input
                    type="text"
                    required
                    value={holderName}
                    onChange={(e) => setHolderName(e.target.value)}
                    placeholder="Nome completo do tabelião ou oficial"
                    className="w-full ui-control"
                  />
                </div>

                <div className="md:col-span-6">
                  <label className="block text-xs font-semibold mb-1.5">
                    Nome oficial do cartório
                  </label>
                  <input
                    type="text"
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    placeholder="Ex.: 1º Registro de Imóveis..."
                    className="w-full ui-control"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold mb-1.5">CNS</label>
                  <input
                    type="text"
                    value={cnsCode}
                    onChange={(e) => setCnsCode(e.target.value)}
                    placeholder="Ex.: 06.077-2"
                    className="w-full ui-control font-mono tabular-nums-strict"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold mb-1.5">CPF ou CNPJ</label>
                  <input
                    type="text"
                    value={documentNumber}
                    onChange={(e) => setDocumentNumber(e.target.value)}
                    placeholder="00.000.000/0001-00"
                    className="w-full ui-control font-mono tabular-nums-strict"
                  />
                </div>

                <div className="md:col-span-6">
                  <label className="block text-xs font-semibold mb-1.5">Endereço completo</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Rua, número, bairro, cidade - UF, CEP"
                    className="w-full ui-control"
                  />
                </div>
              </div>

              <div className="grid lg:grid-cols-2 gap-4 pt-1">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 theme-accent-text" />
                      E-mails
                    </label>
                    <button
                      type="button"
                      onClick={addEmailSlot}
                      className="text-[11px] font-semibold theme-accent-text hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Adicionar
                    </button>
                  </div>

                  <div className="space-y-2">
                    {emails.map((emailVal, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="email"
                          value={emailVal}
                          onChange={(e) => handleEmailChange(idx, e.target.value)}
                          placeholder={`E-mail ${idx + 1}${idx === 0 ? " (principal)" : ""}`}
                          className="w-full ui-control"
                        />
                        {emails.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeEmailSlot(idx)}
                            className="h-10 w-10 shrink-0 rounded-xl theme-pill flex items-center justify-center text-red-400 hover:bg-red-500/15 cursor-pointer"
                            title={`Remover e-mail ${idx + 1}`}
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 text-emerald-500" />
                      WhatsApp
                    </label>
                    <button
                      type="button"
                      onClick={addWhatsappSlot}
                      className="text-[11px] font-semibold text-emerald-500 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Adicionar
                    </button>
                  </div>

                  <div className="space-y-2">
                    {whatsappNumbers.map((phoneVal, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={phoneVal}
                          onChange={(e) => handleWhatsappChange(idx, e.target.value)}
                          placeholder={`WhatsApp ${idx + 1}: (41) 99988-7766`}
                          className="w-full ui-control font-mono tabular-nums-strict"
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
              </div>

              <div
                className="pt-3 border-t flex justify-end gap-2.5"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <button
                  type="button"
                  onClick={() => resetForm(true)}
                  className="ui-btn ui-btn-secondary"
                >
                  Cancelar
                </button>
                <button type="submit" disabled={saving} className="ui-btn theme-accent-bg">
                  <Save className="w-4 h-4" />
                  {saving
                    ? "Salvando..."
                    : editingId
                      ? "Salvar alterações"
                      : "Salvar titular"}
                </button>
              </div>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* 3. Barra de Filtros + Alternador Lista/Cartões */}
      <section className="squircle-card p-4 sm:p-5 space-y-3 relative z-20">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          <div className="sm:col-span-2 lg:col-span-4 relative">
            <Search className="w-4 h-4 theme-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por titular, cartório, CNS, e-mail ou WhatsApp..."
              className="ui-control !pl-10 w-full"
            />
          </div>

          <div className="lg:col-span-2">
            <AnimatedSelect
              value={classFilter}
              onChange={setClassFilter}
              searchable={false}
              options={[
                { value: "all", label: "Todas as classes" },
                ...REGISTRY_CLASSES.map((cls) => ({ value: cls, label: cls })),
                { value: "__none__", label: "Sem classe CNJ" },
              ]}
            />
          </div>

          <div className="lg:col-span-2">
            <AnimatedSelect
              value={typeFilter}
              onChange={setTypeFilter}
              searchable={false}
              options={filterTypeOptions}
            />
          </div>

          <div className="lg:col-span-2">
            <AnimatedSelect
              value={statusFilter}
              onChange={(val) => setStatusFilter(val as StatusFilter)}
              searchable={false}
              options={STATUS_FILTER_OPTIONS}
            />
          </div>

          <div className="lg:col-span-2">
            <AnimatedSelect
              value={sortBy}
              onChange={(val) => setSortBy(val as SortOption)}
              searchable={false}
              options={SORT_OPTIONS}
            />
          </div>
        </div>

        <div
          className="pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 theme-text-muted font-mono tabular-nums-strict">
              <Filter className="w-3.5 h-3.5 theme-accent-text" />
              Mostrando <strong className="theme-text-primary">{filteredAccounts.length}</strong> de{" "}
              {clientAccounts.length} titulares
            </span>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 text-[11px] font-semibold theme-accent-text hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Limpar filtros
              </button>
            )}
          </div>

          <div
            className="inline-flex p-1 rounded-xl border gap-1"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-elevated)",
            }}
          >
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-pressed={viewMode === "list"}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                viewMode === "list"
                  ? "theme-accent-bg"
                  : "theme-text-muted hover:text-[var(--text-primary)]"
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Lista
            </button>
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              aria-pressed={viewMode === "cards"}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                viewMode === "cards"
                  ? "theme-accent-bg"
                  : "theme-text-muted hover:text-[var(--text-primary)]"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Cartões
            </button>
          </div>
        </div>
      </section>

      {/* 4. Visualização Principal Simplificada */}
      <section className="squircle-card p-4 sm:p-5 relative z-10">
        {filteredAccounts.length === 0 ? (
          <div className="py-10 text-center space-y-2.5">
            <p className="text-sm font-semibold">Nenhum titular encontrado com esses filtros.</p>
            <p className="text-xs theme-text-muted">
              Tente limpar os filtros ou cadastrar um novo titular buscando no Justiça Aberta.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="ui-btn ui-btn-sm ui-btn-secondary"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Limpar filtros
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenNewForm}
                className="ui-btn ui-btn-sm theme-accent-bg"
              >
                <Plus className="w-3.5 h-3.5" /> Novo titular
              </button>
            </div>
          </div>
        ) : viewMode === "list" ? (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead
                  className="border-b theme-text-muted font-mono text-[10px] uppercase"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <tr>
                    <th className="py-2.5 pr-3">Titular / Cartório</th>
                    <th className="py-2.5 pr-3">Classe e tipo</th>
                    <th className="py-2.5 pr-3">CNS</th>
                    <th className="py-2.5 pr-3">Contatos</th>
                    <th className="py-2.5 pr-3">Cliente</th>
                    <th className="py-2.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-current/10">
                  {filteredAccounts.map((acc) => {
                    const linkedClient = linkedClientByAccountId.get(acc.id);
                    const { displayClass, displayType } = resolveDisplayClassAndType(acc);
                    const pendingFlags = getPendingFlags(acc, linkedClient);
                    const isExpanded = expandedAccountId === acc.id;

                    return (
                      <Fragment key={acc.id}>
                        <tr
                          onClick={() =>
                            setExpandedAccountId((prev) => (prev === acc.id ? null : acc.id))
                          }
                          className={`cursor-pointer transition-colors ${
                            isExpanded ? "bg-[var(--bg-hover)]" : "hover:bg-[var(--bg-hover)]"
                          }`}
                        >
                          <td className="py-3 pr-3 max-w-[280px]">
                            <div className="flex items-center gap-2">
                              <ChevronDown
                                className={`w-3.5 h-3.5 theme-text-muted shrink-0 transition-transform ${
                                  isExpanded ? "rotate-180 theme-accent-text" : ""
                                }`}
                              />
                              <div className="min-w-0">
                                <div className="font-bold truncate">{acc.holder_name}</div>
                                {acc.legal_name && (
                                  <div className="text-[11px] theme-text-muted truncate">
                                    {acc.legal_name}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-3 pr-3 whitespace-nowrap">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {displayClass ? (
                                <span
                                  className="px-2 py-0.5 rounded-md theme-pill border font-mono text-[10px] font-bold theme-accent-text"
                                  style={{ borderColor: "var(--border-subtle)" }}
                                >
                                  {displayClass}
                                </span>
                              ) : (
                                <span className="text-[10px] font-mono text-amber-400">
                                  Sem classe
                                </span>
                              )}
                              {displayType && (
                                <span className="text-[11px] theme-text-muted truncate max-w-[180px]">
                                  {displayType}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 pr-3 font-mono text-[11px] whitespace-nowrap tabular-nums-strict">
                            {acc.cns_code ? (
                              <span className="text-emerald-400 font-semibold">
                                {acc.cns_code}
                              </span>
                            ) : (
                              <span className="theme-text-muted">—</span>
                            )}
                          </td>

                          <td className="py-3 pr-3 whitespace-nowrap">
                            <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums-strict">
                              <span
                                className={`inline-flex items-center gap-1 ${
                                  acc.emails?.length ? "" : "theme-text-muted opacity-50"
                                }`}
                                title={(acc.emails || []).join(", ") || "Sem e-mail"}
                              >
                                <Mail className="w-3.5 h-3.5 theme-accent-text" />
                                {acc.emails?.length || 0}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 ${
                                  acc.whatsapp_numbers?.length
                                    ? "text-emerald-400 font-semibold"
                                    : "theme-text-muted opacity-50"
                                }`}
                                title={(acc.whatsapp_numbers || []).join(", ") || "Sem WhatsApp"}
                              >
                                <Smartphone className="w-3.5 h-3.5" />
                                {acc.whatsapp_numbers?.length || 0}
                              </span>
                            </div>
                          </td>

                          <td className="py-3 pr-3 max-w-[190px]">
                            {linkedClient ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400 truncate max-w-full">
                                <Link2 className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{linkedClient.display_name}</span>
                              </span>
                            ) : (
                              <span className="text-[11px] font-mono theme-text-muted">
                                Sem vínculo
                              </span>
                            )}
                          </td>

                          <td
                            className="py-3 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              {linkedClient && (
                                <button
                                  type="button"
                                  onClick={() => onSendToAccount(String(linkedClient.id))}
                                  className="ui-btn ui-btn-sm theme-accent-bg px-2.5"
                                  title="Agendar envio"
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
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr>
                            <td colSpan={6} className="py-3.5 px-4">
                              <div
                                className="p-3.5 rounded-2xl theme-pill border grid md:grid-cols-12 gap-3 text-xs"
                                style={{ borderColor: "var(--border-subtle)" }}
                              >
                                <div className="md:col-span-5 space-y-1">
                                  <div className="text-[10px] font-mono uppercase theme-text-muted">
                                    Documentos e endereço
                                  </div>
                                  <div className="font-mono text-[11px] tabular-nums-strict">
                                    <strong>CPF/CNPJ:</strong>{" "}
                                    {acc.document_number || "Não informado"}
                                  </div>
                                  <div className="text-[11px] theme-text-muted">
                                    <strong className="theme-text-primary">Endereço:</strong>{" "}
                                    {acc.address || "Não informado"}
                                  </div>
                                  {pendingFlags.length > 0 && (
                                    <div className="flex flex-wrap gap-1 pt-1">
                                      {pendingFlags.map((flag) => (
                                        <span
                                          key={flag}
                                          className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-400 font-mono text-[10px]"
                                        >
                                          {flag}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                <div className="md:col-span-4 space-y-1">
                                  <div className="text-[10px] font-mono uppercase theme-text-muted">
                                    E-mails ({acc.emails?.length || 0})
                                  </div>
                                  {acc.emails?.length ? (
                                    <div className="flex flex-wrap gap-1">
                                      {acc.emails.map((em) => (
                                        <span
                                          key={em}
                                          className="px-2 py-0.5 rounded-md border text-[10px] font-mono"
                                          style={{
                                            borderColor: "var(--border-subtle)",
                                            backgroundColor: "var(--bg-surface-strong)",
                                          }}
                                        >
                                          {em}
                                        </span>
                                      ))}
                                    </div>
                                  ) : (
                                    <span className="text-[11px] theme-text-muted">
                                      Nenhum e-mail cadastrado.
                                    </span>
                                  )}
                                </div>

                                <div className="md:col-span-3 space-y-1">
                                  <div className="text-[10px] font-mono uppercase theme-text-muted">
                                    WhatsApp ({acc.whatsapp_numbers?.length || 0})
                                  </div>
                                  {acc.whatsapp_numbers?.length ? (
                                    <div className="flex flex-wrap gap-1">
                                      {acc.whatsapp_numbers.map((ph) => (
                                        <span
                                          key={ph}
                                          className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-mono tabular-nums-strict"
                                        >
                                          {ph}
                                        </span>
                                      ))}
                                    </div>
                                  ) : (
                                    <span className="text-[11px] theme-text-muted">
                                      Nenhum WhatsApp cadastrado.
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="space-y-2.5 md:hidden">
              {filteredAccounts.map((acc) => {
                const linkedClient = linkedClientByAccountId.get(acc.id);
                const { displayClass, displayType } = resolveDisplayClassAndType(acc);
                return (
                  <div
                    key={acc.id}
                    className="p-3.5 rounded-2xl theme-pill border space-y-2"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {displayClass && (
                            <span className="text-[10px] font-mono font-bold theme-accent-text">
                              {displayClass}
                            </span>
                          )}
                          {displayType && (
                            <span className="text-[10px] font-mono theme-text-muted truncate">
                              • {displayType}
                            </span>
                          )}
                        </div>
                        <div className="text-sm font-bold truncate">{acc.holder_name}</div>
                        {acc.legal_name && (
                          <div className="text-[11px] theme-text-muted truncate">
                            {acc.legal_name}
                          </div>
                        )}
                      </div>
                      {acc.cns_code && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 font-mono text-[10px] font-bold shrink-0 tabular-nums-strict">
                          {acc.cns_code}
                        </span>
                      )}
                    </div>

                    <div
                      className="pt-2 border-t flex items-center justify-between gap-2"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div className="flex items-center gap-3 text-[11px] font-mono theme-text-muted tabular-nums-strict">
                        <span className="inline-flex items-center gap-1">
                          <Mail className="w-3 h-3 theme-accent-text" /> {acc.emails?.length || 0}
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-400">
                          <Smartphone className="w-3 h-3" /> {acc.whatsapp_numbers?.length || 0}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {linkedClient && (
                          <button
                            type="button"
                            onClick={() => onSendToAccount(String(linkedClient.id))}
                            className="ui-btn ui-btn-sm theme-accent-bg px-2.5"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleEdit(acc)}
                          className="ui-btn ui-btn-sm ui-btn-secondary px-2"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteAccount(acc)}
                          className="ui-btn ui-btn-sm ui-btn-secondary px-2 text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredAccounts.map((acc) => {
              const linkedClient = linkedClientByAccountId.get(acc.id);
              const { displayClass, displayType } = resolveDisplayClassAndType(acc);
              return (
                <article
                  key={acc.id}
                  className="p-4 rounded-2xl theme-pill interactive-card flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {displayClass && (
                            <span
                              className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold theme-accent-text"
                              style={{
                                borderColor: "var(--border-subtle)",
                                backgroundColor: "var(--bg-surface-strong)",
                              }}
                            >
                              {displayClass}
                            </span>
                          )}
                          {displayType && (
                            <span className="text-[10px] font-mono uppercase tracking-wider theme-text-muted font-bold truncate">
                              {displayType}
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-bold leading-snug">{acc.holder_name}</h4>
                      </div>
                      {acc.cns_code && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 font-mono text-[10px] font-bold shrink-0 tabular-nums-strict">
                          CNS {acc.cns_code}
                        </span>
                      )}
                    </div>

                    {acc.legal_name && (
                      <div className="text-xs font-medium opacity-90">{acc.legal_name}</div>
                    )}

                    <div className="space-y-0.5 text-[11px] font-mono theme-text-muted">
                      {acc.document_number && <div>CPF/CNPJ: {acc.document_number}</div>}
                      {acc.address && <div className="line-clamp-2">{acc.address}</div>}
                    </div>

                    {acc.whatsapp_numbers && acc.whatsapp_numbers.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {acc.whatsapp_numbers.map((ph) => (
                          <span
                            key={ph}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-mono tabular-nums-strict"
                          >
                            <Smartphone className="w-2.5 h-2.5" />
                            {ph}
                          </span>
                        ))}
                      </div>
                    )}

                    {acc.emails && acc.emails.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {acc.emails.map((em) => (
                          <span
                            key={em}
                            className="px-2 py-0.5 rounded-lg border text-[10px] font-mono"
                            style={{
                              borderColor: "var(--border-subtle)",
                              backgroundColor: "var(--bg-surface-strong)",
                            }}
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
                        <span className="theme-text-muted">Sem cliente</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {linkedClient && (
                        <button
                          type="button"
                          onClick={() => onSendToAccount(String(linkedClient.id))}
                          className="ui-btn ui-btn-sm theme-accent-bg px-2.5"
                          title="Agendar envio"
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