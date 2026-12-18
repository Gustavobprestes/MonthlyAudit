import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  FileImage,
  FileText,
  ImagePlus,
  MessageSquareText,
  Pencil,
  Plus,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { AnimatedSelect } from "../../../components/AnimatedSelect";
import { WhatsAppIcon } from "../../../components/SoftlanSystemIcons";
import type { ToastTone } from "../../../components/ToastStack";
import { apiFetch } from "../../../lib/api";
import {
  modalBackdropVariants,
  modalPanelVariants,
  pageTransitionVariants,
} from "../../../lib/motion";
import type {
  PdfLetterhead,
  ReportTemplate,
  WhatsappMessageTemplate,
} from "../../../types/audit";
import {
  appendPlaceholder,
  computeSectionNumbers,
  REPORT_PLACEHOLDER_GROUPS,
  REPORT_SECTION_DEFINITIONS,
  type SectionTextKey,
} from "../reportPlaceholders";

interface PdfCustomizationTabProps {
  templates: ReportTemplate[];
  letterheads: PdfLetterhead[];
  whatsappTemplates?: WhatsappMessageTemplate[];
  onRefreshWhatsappTemplates?: () => Promise<void>;
  onCreateTemplate: (payload: {
    name: string;
    show_glpi_tickets: boolean;
    show_glpi_inventory: boolean;
    show_provimento_cnj: boolean;
    show_plantao_obito: boolean;
    show_bitdefender: boolean;
    show_backups: boolean;
    letterhead_id: number | null;
    default_executive_summary: string;
    section_texts?: Record<string, string>;
  }) => Promise<void>;
  onUpdateTemplate: (
    tpl: ReportTemplate,
    updates: {
      name: string;
      show_glpi_tickets: boolean;
      show_glpi_inventory: boolean;
      show_provimento_cnj: boolean;
      show_plantao_obito: boolean;
      show_bitdefender: boolean;
      show_backups: boolean;
      letterhead_id: number | null;
      default_executive_summary: string;
      section_texts?: Record<string, string>;
    }
  ) => Promise<void>;
  onDeleteTemplate: (tpl: ReportTemplate) => void;
  onCreateLetterhead: (payload: {
    name: string;
    image_data: string;
    margin_top_mm: number;
    margin_bottom_mm: number;
    hide_default_header: boolean;
    hide_default_footer: boolean;
  }) => Promise<void>;
  onDeleteLetterhead: (lh: PdfLetterhead) => void;
  onNotify: (msg: string, tone?: ToastTone) => void;
}

const DEFAULT_WA_BODY =
  "Olá, *{titular}*! Segue em anexo o Relatório Executivo de Auditoria Técnica Mensal referente à competência *{competencia}* ({cliente} — CNS {cns}).\n\nCódigo de integridade SHA-256: `{hash}`\nAtenciosamente,\n*Equipe Softlan TI*";

function normalizeLetterheadToA4(
  sourceUrl: string,
  fitMode: "contain" | "cover"
): Promise<{ dataUrl: string; suggestedTopMm: number; suggestedBottomMm: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const targetW = 1240;
      const targetH = 1754;
      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas indisponível no navegador."));
        return;
      }

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, targetW, targetH);

      const scale =
        fitMode === "cover"
          ? Math.max(targetW / img.width, targetH / img.height)
          : Math.min(targetW / img.width, targetH / img.height);

      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const offsetX = (targetW - drawW) / 2;
      const offsetY = (targetH - drawH) / 2;
      ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

      let suggestedTopMm = 36;
      let suggestedBottomMm = 24;
      try {
        const pixels = ctx.getImageData(0, 0, targetW, targetH).data;
        const maxHeaderScanY = Math.floor(targetH * 0.24);
        let lastTopArtRow = 0;
        for (let y = 0; y < maxHeaderScanY; y += 2) {
          let nonWhiteCount = 0;
          for (let x = 40; x < targetW - 40; x += 8) {
            const idx = (y * targetW + x) * 4;
            if (pixels[idx] < 244 || pixels[idx + 1] < 244 || pixels[idx + 2] < 244) {
              nonWhiteCount++;
            }
          }
          if (nonWhiteCount > 3) lastTopArtRow = y;
        }
        if (lastTopArtRow > 20) {
          const detectedTopMm = Math.ceil((lastTopArtRow / targetH) * 297) + 6;
          suggestedTopMm = Math.min(68, Math.max(24, detectedTopMm));
        }

        const minFooterScanY = Math.floor(targetH * 0.82);
        let firstBottomArtRow = targetH;
        for (let y = targetH - 1; y > minFooterScanY; y -= 2) {
          let nonWhiteCount = 0;
          for (let x = 40; x < targetW - 40; x += 8) {
            const idx = (y * targetW + x) * 4;
            if (pixels[idx] < 244 || pixels[idx + 1] < 244 || pixels[idx + 2] < 244) {
              nonWhiteCount++;
            }
          }
          if (nonWhiteCount > 3) firstBottomArtRow = y;
        }
        if (firstBottomArtRow < targetH - 15) {
          const detectedBottomMm = Math.ceil(((targetH - firstBottomArtRow) / targetH) * 297) + 6;
          suggestedBottomMm = Math.min(52, Math.max(18, detectedBottomMm));
        }
      } catch {
        // Mantém margens padrão
      }

      const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
      resolve({ dataUrl, suggestedTopMm, suggestedBottomMm });
    };
    img.onerror = () => reject(new Error("Não foi possível processar a imagem enviada."));
    img.src = sourceUrl;
  });
}

export function PdfCustomizationTab({
  templates,
  letterheads,
  whatsappTemplates = [],
  onRefreshWhatsappTemplates,
  onCreateTemplate,
  onUpdateTemplate,
  onDeleteTemplate,
  onCreateLetterhead,
  onDeleteLetterhead,
  onNotify,
}: PdfCustomizationTabProps) {
  // Estado de Papel Timbrado
  const lhFileRef = useRef<HTMLInputElement>(null);
  const [lhRawSource, setLhRawSource] = useState<string>("");
  const [lhFitMode, setLhFitMode] = useState<"contain" | "cover">("contain");
  const [lhName, setLhName] = useState("");
  const [lhImage, setLhImage] = useState("");
  const [lhMarginTop, setLhMarginTop] = useState(36);
  const [lhMarginBottom, setLhMarginBottom] = useState(24);
  const [lhHideHeader, setLhHideHeader] = useState(true);
  const [lhHideFooter, setLhHideFooter] = useState(true);
  const [savingLh, setSavingLh] = useState(false);
  const [previewModalLh, setPreviewModalLh] = useState<PdfLetterhead | null>(null);

  // Estado de Modelos de Relatório
  const [editingTplId, setEditingTplId] = useState<number | null>(null);
  const [tplName, setTplName] = useState("");
  const [tplLetterheadId, setTplLetterheadId] = useState<string>("");
  const [tplSummary, setTplSummary] = useState("");
  const [tplSectionTexts, setTplSectionTexts] = useState<Record<string, string>>({});
  const [activePdfField, setActivePdfField] = useState<"summary" | SectionTextKey>("conclusion");
  const [showSectionTextsEditor, setShowSectionTextsEditor] = useState(true);
  const [tplGlpiTickets, setTplGlpiTickets] = useState(true);
  const [tplPlantaoObito, setTplPlantaoObito] = useState(true);
  const [tplProvimentoCnj, setTplProvimentoCnj] = useState(true);
  const [tplBitdefender, setTplBitdefender] = useState(true);
  const [tplBackups, setTplBackups] = useState(true);
  const [tplInventory, setTplInventory] = useState(true);
  const [savingTpl, setSavingTpl] = useState(false);

  // Estado de Modelos de Mensagem WhatsApp (Digisac)
  const [editingWaId, setEditingWaId] = useState<number | null>(null);
  const [waName, setWaName] = useState("");
  const [waDescription, setWaDescription] = useState("");
  const [waBody, setWaBody] = useState(DEFAULT_WA_BODY);
  const [waIsDefault, setWaIsDefault] = useState(false);
  const [savingWa, setSavingWa] = useState(false);

  const templateSectionNumbers = useMemo(
    () =>
      computeSectionNumbers({
        hasExecutiveSection: true,
        show_bitdefender: tplBitdefender,
        show_backups: tplBackups,
        show_glpi_tickets: tplGlpiTickets,
        show_plantao_obito: tplPlantaoObito,
        show_provimento_cnj: tplProvimentoCnj,
        show_glpi_inventory: tplInventory,
      }),
    [
      tplBitdefender,
      tplBackups,
      tplGlpiTickets,
      tplPlantaoObito,
      tplProvimentoCnj,
      tplInventory,
    ]
  );

  const handleInsertPdfPlaceholder = (token: string) => {
    if (activePdfField === "summary") {
      setTplSummary((prev) => appendPlaceholder(prev, token));
      return;
    }
    setTplSectionTexts((prev) => ({
      ...prev,
      [activePdfField]: appendPlaceholder(prev[activePdfField] || "", token),
    }));
  };

  const applyA4Normalization = async (rawUrl: string, mode: "contain" | "cover") => {
    try {
      const res = await normalizeLetterheadToA4(rawUrl, mode);
      setLhImage(res.dataUrl);
      setLhMarginTop(res.suggestedTopMm);
      setLhMarginBottom(res.suggestedBottomMm);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Erro ao formatar timbrado A4.", "error");
    }
  };

  const handleLetterheadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      onNotify("Selecione uma imagem PNG, JPG ou WebP.", "warning");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      onNotify("Selecione um arquivo de imagem de até 8 MB.", "warning");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const raw = String(reader.result || "");
      setLhRawSource(raw);
      if (!lhName.trim()) {
        setLhName(file.name.replace(/\.[^.]+$/, ""));
      }
      await applyA4Normalization(raw, lhFitMode);
      onNotify("Imagem ajustada automaticamente para folha A4 oficial!", "info");
    };
    reader.readAsDataURL(file);
  };

  const handleChangeFitMode = async (mode: "contain" | "cover") => {
    setLhFitMode(mode);
    if (lhRawSource) {
      await applyA4Normalization(lhRawSource, mode);
    }
  };

  const handleSaveLetterhead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lhName.trim() || !lhImage) return;
    setSavingLh(true);
    try {
      await onCreateLetterhead({
        name: lhName.trim(),
        image_data: lhImage,
        margin_top_mm: Math.min(80, Math.max(10, Number(lhMarginTop) || 36)),
        margin_bottom_mm: Math.min(60, Math.max(10, Number(lhMarginBottom) || 24)),
        hide_default_header: lhHideHeader,
        hide_default_footer: lhHideFooter,
      });
      setLhName("");
      setLhRawSource("");
      setLhImage("");
      setLhMarginTop(36);
      setLhMarginBottom(24);
      setLhHideHeader(true);
      setLhHideFooter(true);
    } finally {
      setSavingLh(false);
    }
  };

  const resetTemplateForm = () => {
    setEditingTplId(null);
    setTplName("");
    setTplLetterheadId("");
    setTplSummary("");
    setTplSectionTexts({});
    setActivePdfField("conclusion");
    setTplGlpiTickets(true);
    setTplPlantaoObito(true);
    setTplProvimentoCnj(true);
    setTplBitdefender(true);
    setTplBackups(true);
    setTplInventory(true);
  };

  const startEditTemplate = (tpl: ReportTemplate) => {
    setEditingTplId(tpl.id);
    setTplName(tpl.name);
    setTplLetterheadId(tpl.letterhead_id ? String(tpl.letterhead_id) : "");
    setTplSummary(tpl.default_executive_summary || "");
    setTplSectionTexts(tpl.section_texts ? { ...tpl.section_texts } : {});
    setShowSectionTextsEditor(true);
    setTplGlpiTickets(tpl.show_glpi_tickets);
    setTplPlantaoObito(tpl.show_plantao_obito ?? true);
    setTplProvimentoCnj(tpl.show_provimento_cnj);
    setTplBitdefender(tpl.show_bitdefender);
    setTplBackups(tpl.show_backups);
    setTplInventory(tpl.show_glpi_inventory);
  };

  const handleSubmitTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim()) {
      onNotify("Informe o nome do modelo de relatório.", "warning");
      return;
    }
    setSavingTpl(true);
    try {
      const cleanedSections: Record<string, string> = {};
      for (const [k, v] of Object.entries(tplSectionTexts)) {
        if (v && v.trim()) {
          cleanedSections[k] = v.trim();
        }
      }

      const payload = {
        name: tplName.trim(),
        show_glpi_tickets: tplGlpiTickets,
        show_glpi_inventory: tplInventory,
        show_provimento_cnj: tplProvimentoCnj,
        show_plantao_obito: tplPlantaoObito,
        show_bitdefender: tplBitdefender,
        show_backups: tplBackups,
        letterhead_id: tplLetterheadId ? Number(tplLetterheadId) : null,
        default_executive_summary: tplSummary.trim(),
        section_texts: cleanedSections,
      };

      if (editingTplId) {
        const current = templates.find((t) => t.id === editingTplId);
        if (current) {
          await onUpdateTemplate(current, payload);
        }
      } else {
        await onCreateTemplate(payload);
      }
      resetTemplateForm();
    } finally {
      setSavingTpl(false);
    }
  };

  const resetWhatsappForm = () => {
    setEditingWaId(null);
    setWaName("");
    setWaDescription("");
    setWaBody(DEFAULT_WA_BODY);
    setWaIsDefault(false);
  };

  const startEditWhatsappTemplate = (item: WhatsappMessageTemplate) => {
    setEditingWaId(item.id);
    setWaName(item.name);
    setWaDescription(item.description || "");
    setWaBody(item.message_body);
    setWaIsDefault(item.is_default);
  };

  const handleSubmitWhatsappTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waName.trim() || !waBody.trim()) {
      onNotify("Informe o nome e o texto do modelo de mensagem WhatsApp.", "warning");
      return;
    }
    setSavingWa(true);
    try {
      const payload = {
        name: waName.trim(),
        description: waDescription.trim() || null,
        message_body: waBody.trim(),
        is_default: waIsDefault,
      };
      if (editingWaId) {
        await apiFetch(`/api/v1/whatsapp-templates/${editingWaId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        onNotify("Modelo de mensagem WhatsApp atualizado!", "success");
      } else {
        await apiFetch("/api/v1/whatsapp-templates", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        onNotify("Novo modelo de mensagem WhatsApp criado!", "success");
      }
      resetWhatsappForm();
      await onRefreshWhatsappTemplates?.();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Erro ao salvar modelo de mensagem WhatsApp.",
        "error"
      );
    } finally {
      setSavingWa(false);
    }
  };

  const handleDeleteWhatsappTemplate = async (item: WhatsappMessageTemplate) => {
    try {
      await apiFetch(`/api/v1/whatsapp-templates/${item.id}`, { method: "DELETE" });
      onNotify(`Modelo "${item.name}" removido.`, "info");
      if (editingWaId === item.id) resetWhatsappForm();
      await onRefreshWhatsappTemplates?.();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Falha ao excluir modelo de mensagem.",
        "error"
      );
    }
  };

  const getLetterheadName = (id?: number | null) =>
    id ? letterheads.find((lh) => lh.id === id)?.name || `Timbrado #${id}` : "Sem timbrado (Padrão)";

  const activeFieldLabel = useMemo(() => {
    if (activePdfField === "summary") return "Parecer Executivo Padrão";
    const found = REPORT_SECTION_DEFINITIONS.find((d) => d.key === activePdfField);
    if (!found) return "Seção selecionada";
    const num = templateSectionNumbers[found.key];
    return num ? `${num}. ${found.title}` : found.title;
  }, [activePdfField, templateSectionNumbers]);

  return (
    <motion.div
      key="tab-pdf-customization"
      variants={pageTransitionVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="space-y-6 w-full"
    >
      {/* 1. Biblioteca & Pré-Visualização de Papéis Timbrados A4 */}
      <section className="squircle-card p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2">
            <FileImage className="w-5 h-5 theme-accent-text" />
            Papéis Timbrados A4 para Relatórios PDF ({letterheads.length})
          </h2>
          <p className="text-xs theme-text-muted">
            As imagens enviadas são automaticamente alinhadas na proporção oficial A4 (210mm ×
            297mm) com pré-visualização ao vivo das margens de texto.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveLetterhead}
            className="lg:col-span-8 p-4 sm:p-5 rounded-2xl theme-pill space-y-4"
          >
            <div className="grid sm:grid-cols-12 gap-4 items-end">
              <div className="sm:col-span-6">
                <label className="block text-xs font-semibold mb-1.5">
                  Nome do Papel Timbrado *
                </label>
                <input
                  type="text"
                  required
                  value={lhName}
                  onChange={(e) => setLhName(e.target.value)}
                  placeholder="Ex: Timbrado Softlan Laranja A4"
                  className="w-full ui-control"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold mb-1.5">Margem Topo (mm)</label>
                <input
                  type="number"
                  min={12}
                  max={80}
                  value={lhMarginTop}
                  onChange={(e) => setLhMarginTop(Number(e.target.value))}
                  className="w-full ui-control font-mono"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold mb-1.5">Margem Base (mm)</label>
                <input
                  type="number"
                  min={12}
                  max={60}
                  value={lhMarginBottom}
                  onChange={(e) => setLhMarginBottom(Number(e.target.value))}
                  className="w-full ui-control font-mono"
                />
              </div>
            </div>

            {lhRawSource && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold theme-text-muted">Enquadramento A4:</span>
                <button
                  type="button"
                  onClick={() => handleChangeFitMode("contain")}
                  className={`ui-btn ui-btn-sm ${
                    lhFitMode === "contain" ? "theme-accent-bg" : "ui-btn-secondary"
                  }`}
                >
                  Inteiro sem cortes (Recomendado)
                </button>
                <button
                  type="button"
                  onClick={() => handleChangeFitMode("cover")}
                  className={`ui-btn ui-btn-sm ${
                    lhFitMode === "cover" ? "theme-accent-bg" : "ui-btn-secondary"
                  }`}
                >
                  Preencher bordas (Cover)
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-1 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={lhHideHeader}
                  onChange={(e) => setLhHideHeader(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent)] rounded cursor-pointer"
                />
                <span>Usar cabeçalho enxuto (ocultar banner padrão)</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={lhHideFooter}
                  onChange={(e) => setLhHideFooter(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent)] rounded cursor-pointer"
                />
                <span>Ocultar rodapé padrão do PDF</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div>
                <input
                  ref={lhFileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLetterheadFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => lhFileRef.current?.click()}
                  className="ui-btn ui-btn-secondary"
                >
                  <ImagePlus className="w-4 h-4 theme-accent-text" />
                  {lhImage ? "Trocar Arte do Timbrado" : "Selecionar Arte (PNG/JPG)"}
                </button>
              </div>

              <button
                type="submit"
                disabled={savingLh || !lhName.trim() || !lhImage}
                className="ui-btn theme-accent-bg"
              >
                <Plus className="w-4 h-4" />
                {savingLh ? "Salvando..." : "Salvar Papel Timbrado"}
              </button>
            </div>
          </form>

          {/* Pré-visualização A4 ao Vivo */}
          <div className="lg:col-span-4 flex flex-col items-center">
            <span className="text-[10px] font-mono uppercase tracking-wider theme-text-muted mb-2">
              Pré-Visualização A4 &amp; Área Útil do Texto
            </span>
            <div
              className="relative w-52 aspect-[210/297] rounded-xl overflow-hidden shadow-2xl border bg-white text-slate-900 select-none"
              style={{ borderColor: "var(--border-strong)" }}
            >
              {lhImage ? (
                <img
                  src={lhImage}
                  alt="Pré-visualização A4"
                  className="absolute inset-0 w-full h-full object-fill"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-[11px] text-slate-400 text-center px-4">
                  Envie uma arte para visualizar o alinhamento A4
                </div>
              )}

              <div
                style={{
                  top: `${(lhMarginTop / 297) * 100}%`,
                  bottom: `${(lhMarginBottom / 297) * 100}%`,
                  left: `${(15 / 210) * 100}%`,
                  right: `${(15 / 210) * 100}%`,
                }}
                className="absolute border border-dashed border-orange-500/80 bg-white/70 backdrop-blur-[1px] p-2 flex flex-col justify-between pointer-events-none"
              >
                <div className="space-y-1">
                  <div className="border-b border-orange-500 pb-1 flex justify-between items-end">
                    <span className="text-[7px] font-black text-slate-900">Nome do Cartório</span>
                    <span className="text-[6px] font-mono text-orange-600">2026-12</span>
                  </div>
                  <div className="h-2 w-2/3 rounded bg-slate-300/90" />
                  <div className="h-4 w-full rounded bg-slate-200/90" />
                  <div className="grid grid-cols-3 gap-1 pt-0.5">
                    <div className="h-4 rounded bg-emerald-100 border border-emerald-300" />
                    <div className="h-4 rounded bg-sky-100 border border-sky-300" />
                    <div className="h-4 rounded bg-orange-100 border border-orange-300" />
                  </div>
                </div>
                <div className="text-[6px] font-mono text-right text-slate-600">Página 1 de 4</div>
              </div>
            </div>
          </div>
        </div>

        {letterheads.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4 pt-2">
            {letterheads.map((lh) => (
              <div
                key={lh.id}
                className="p-3.5 rounded-2xl theme-pill interactive-card flex flex-col justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => setPreviewModalLh(lh)}
                    className="group relative w-16 aspect-[210/297] rounded-lg overflow-hidden border shrink-0 bg-white cursor-pointer"
                    style={{ borderColor: "var(--border-subtle)" }}
                    title="Ampliar pré-visualização A4"
                  >
                    <img
                      src={lh.image_data}
                      alt={lh.name}
                      className="w-full h-full object-fill"
                    />
                    <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                      <Eye className="w-4 h-4" />
                    </span>
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 className="text-sm font-bold leading-snug truncate">{lh.name}</h3>
                    <div className="text-[11px] font-mono theme-text-muted tabular-nums-strict">
                      Topo: {lh.margin_top_mm}mm • Base: {lh.margin_bottom_mm}mm
                    </div>
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {lh.hide_default_header && (
                        <span className="px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-400 text-[10px] font-semibold">
                          Cabeçalho enxuto
                        </span>
                      )}
                      {lh.hide_default_footer && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 text-[10px] font-semibold">
                          Sem rodapé padrão
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div
                  className="pt-2.5 border-t flex items-center justify-between text-[11px] font-mono theme-text-muted"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <button
                    type="button"
                    onClick={() => setPreviewModalLh(lh)}
                    className="inline-flex items-center gap-1 font-sans font-semibold theme-accent-text hover:underline cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Visualizar A4
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteLetterhead(lh)}
                    className="ui-btn ui-btn-sm ui-btn-secondary px-2 text-red-500 hover:bg-red-500/20"
                    title="Excluir papel timbrado"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Modelos de Relatório & Textos Padrão por Numeração */}
      <section className="squircle-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <BookmarkCheck className="w-5 h-5 theme-accent-text" />
              Modelos de Relatório &amp; Textos Padrão por Numeração ({templates.length})
            </h2>
            <p className="text-xs theme-text-muted">
              Configure os pilares ativos, o papel timbrado e personalize o texto padrão de cada
              seção numerada (incluindo Conclusão e Termo de Conformidade) com variáveis dinâmicas.
            </p>
          </div>

          {editingTplId && (
            <button
              type="button"
              onClick={resetTemplateForm}
              className="ui-btn ui-btn-sm ui-btn-secondary"
            >
              <X className="w-3.5 h-3.5" /> Cancelar Edição
            </button>
          )}
        </div>

        <form onSubmit={handleSubmitTemplate} className="p-4 sm:p-5 rounded-2xl theme-pill space-y-5">
          <div className="grid md:grid-cols-12 gap-4">
            <div className="md:col-span-6">
              <label className="block text-xs font-semibold mb-1.5">Nome do Modelo *</label>
              <input
                type="text"
                required
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="Ex: Completo Serventia CNJ (Timbrado Laranja)"
                className="w-full ui-control"
              />
            </div>

            <div className="md:col-span-6">
              <label className="block text-xs font-semibold mb-1.5">
                Papel Timbrado Associado ao Modelo
              </label>
              <AnimatedSelect
                value={tplLetterheadId}
                onChange={setTplLetterheadId}
                searchable={false}
                placeholder="Sem papel timbrado (Padrão)"
                options={[
                  { value: "", label: "Sem papel timbrado (Padrão)" },
                  ...letterheads.map((lh) => ({
                    value: String(lh.id),
                    label: lh.name,
                    sublabel: `Topo ${lh.margin_top_mm}mm • Base ${lh.margin_bottom_mm}mm`,
                  })),
                ]}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold">Seções Ativas no Modelo</span>
            <div className="flex flex-wrap gap-2">
              {[
                { label: "Chamados GLPI", val: tplGlpiTickets, set: setTplGlpiTickets },
                { label: "Plantão do Óbito", val: tplPlantaoObito, set: setTplPlantaoObito },
                { label: "Provimento CNJ", val: tplProvimentoCnj, set: setTplProvimentoCnj },
                { label: "Bitdefender EDR", val: tplBitdefender, set: setTplBitdefender },
                { label: "Backups (Zabbix/B2)", val: tplBackups, set: setTplBackups },
                { label: "Inventário Unificado", val: tplInventory, set: setTplInventory },
              ].map((sec) => (
                <button
                  key={sec.label}
                  type="button"
                  onClick={() => sec.set(!sec.val)}
                  className={`ui-btn ui-btn-sm ${
                    sec.val ? "theme-accent-bg" : "ui-btn-secondary opacity-75"
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      sec.val ? "bg-white" : "bg-current opacity-40"
                    }`}
                  />
                  {sec.label}
                </button>
              ))}
            </div>
          </div>

          {/* Barra Interativa de Placeholders Dinâmicos */}
          <div
            className="p-3.5 rounded-xl border space-y-2.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 theme-accent-text" />
                Inserir Placeholder no Campo Selecionado:
              </span>
              <span className="text-[11px] font-mono theme-accent-text font-semibold">
                Campo ativo: {activeFieldLabel}
              </span>
            </div>

            <div className="space-y-2">
              {REPORT_PLACEHOLDER_GROUPS.map((grp) => (
                <div key={grp.group} className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-mono uppercase tracking-wider theme-text-muted mr-1">
                    {grp.group}:
                  </span>
                  {grp.items.map((item) => (
                    <button
                      key={item.token}
                      type="button"
                      onClick={() => handleInsertPdfPlaceholder(item.token)}
                      title={item.label}
                      className="px-2 py-0.5 rounded-md text-[11px] font-mono border hover:opacity-90 transition cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {item.token}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">
              Parecer Executivo Padrão (Quadro de Síntese Gerencial — Editável a cada emissão)
            </label>
            <textarea
              data-lenis-prevent
              rows={3}
              value={tplSummary}
              onFocus={() => setActivePdfField("summary")}
              onChange={(e) => setTplSummary(e.target.value)}
              placeholder="Ex: Durante a competência {competencia}, acompanhamos a infraestrutura de {cliente} (CNS {cns}), mantendo {estacoes_protegidas} estações protegidas e {sla_suporte} de SLA nos atendimentos."
              className="w-full theme-input p-3.5 text-xs leading-relaxed"
            />
          </div>

          {/* Textos Padrão por Numeração */}
          <div
            className="pt-3 border-t space-y-3"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 theme-accent-text" />
                  Textos Padrão por Numeração do Laudo
                </h3>
                <p className="text-[11px] theme-text-muted">
                  Deixe em branco para usar o texto institucional padrão da SoftlanTI ou preencha
                  para personalizar a seção no modelo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSectionTextsEditor((v) => !v)}
                className="ui-btn ui-btn-sm ui-btn-secondary"
              >
                {showSectionTextsEditor ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" /> Recolher Seções
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" /> Expandir Seções
                  </>
                )}
              </button>
            </div>

            {showSectionTextsEditor && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {REPORT_SECTION_DEFINITIONS.map((def) => {
                  const isSectionEnabled =
                    def.alwaysNumbered ||
                    def.isSubBox ||
                    (def.toggleFlag === "show_bitdefender" && tplBitdefender) ||
                    (def.toggleFlag === "show_backups" && tplBackups) ||
                    (def.toggleFlag === "show_glpi_tickets" && tplGlpiTickets) ||
                    (def.toggleFlag === "show_plantao_obito" && tplPlantaoObito) ||
                    (def.toggleFlag === "show_provimento_cnj" && tplProvimentoCnj) ||
                    (def.toggleFlag === "show_glpi_inventory" && tplInventory);

                  if (!isSectionEnabled) return null;

                  const dynamicNumber = templateSectionNumbers[def.key];
                  const headingLabel = dynamicNumber
                    ? `${dynamicNumber}. ${def.title}`
                    : def.title;
                  const isFocused = activePdfField === def.key;

                  return (
                    <div
                      key={def.key}
                      className="p-3.5 rounded-xl border space-y-1.5 transition"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: isFocused ? "var(--accent)" : "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">{headingLabel}</span>
                        {tplSectionTexts[def.key]?.trim() && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 text-[10px] font-bold">
                            Personalizado
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] theme-text-muted">{def.description}</p>
                      <textarea
                        data-lenis-prevent
                        rows={3}
                        value={tplSectionTexts[def.key] || ""}
                        onFocus={() => setActivePdfField(def.key)}
                        onChange={(e) =>
                          setTplSectionTexts((prev) => ({
                            ...prev,
                            [def.key]: e.target.value,
                          }))
                        }
                        placeholder={def.defaultPlaceholder}
                        className="w-full theme-input p-2.5 text-xs leading-relaxed"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={savingTpl} className="ui-btn theme-accent-bg">
              <Check className="w-4 h-4" />
              {savingTpl
                ? "Salvando..."
                : editingTplId
                  ? "Atualizar Modelo"
                  : "Criar Novo Modelo"}
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {templates.map((tpl) => {
            const customSectionsCount = Object.values(tpl.section_texts || {}).filter((v) =>
              Boolean(v && v.trim())
            ).length;
            return (
              <div
                key={tpl.id}
                className="p-4 rounded-2xl theme-pill interactive-card flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold leading-snug">{tpl.name}</h3>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditTemplate(tpl)}
                        className="ui-btn ui-btn-sm ui-btn-secondary px-2"
                        title="Editar modelo e textos por numeração"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTemplate(tpl)}
                        className="ui-btn ui-btn-sm ui-btn-secondary px-2 hover:bg-red-500/20 text-red-500"
                        title="Excluir modelo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                    <span className="theme-accent-text">
                      Timbrado: {getLetterheadName(tpl.letterhead_id)}
                    </span>
                    {customSectionsCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 font-sans font-bold text-[10px]">
                        {customSectionsCount} seção(ões) editada(s)
                      </span>
                    )}
                  </div>

                  <p className="text-xs theme-text-muted line-clamp-3 leading-relaxed">
                    {tpl.default_executive_summary || "Síntese gerencial dinâmica por competência."}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Modelos de Mensagem Padrão para Envio via WhatsApp (Digisac) */}
      <section className="squircle-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <WhatsAppIcon size={20} className="text-emerald-500" />
              Modelos de Envio Padrão — WhatsApp / Digisac ({whatsappTemplates.length})
            </h2>
            <p className="text-xs theme-text-muted">
              Crie mensagens padrão personalizadas clicando nos placeholders dinâmicos abaixo para
              envios manuais, em lote e agendados.
            </p>
          </div>

          {editingWaId && (
            <button
              type="button"
              onClick={resetWhatsappForm}
              className="ui-btn ui-btn-sm ui-btn-secondary"
            >
              <X className="w-3.5 h-3.5" /> Cancelar Edição
            </button>
          )}
        </div>

        <form
          onSubmit={handleSubmitWhatsappTemplate}
          className="p-4 sm:p-5 rounded-2xl theme-pill space-y-4"
        >
          <div className="grid md:grid-cols-12 gap-4">
            <div className="md:col-span-5">
              <label className="block text-xs font-semibold mb-1.5">
                Nome do Modelo de Mensagem *
              </label>
              <input
                type="text"
                required
                value={waName}
                onChange={(e) => setWaName(e.target.value)}
                placeholder="Ex: Envio Mensal Cartórios CNJ"
                className="w-full ui-control"
              />
            </div>

            <div className="md:col-span-7">
              <label className="block text-xs font-semibold mb-1.5">
                Descrição / Finalidade (Opcional)
              </label>
              <input
                type="text"
                value={waDescription}
                onChange={(e) => setWaDescription(e.target.value)}
                placeholder="Ex: Mensagem formal usada nos disparos recorrentes do dia 05"
                className="w-full ui-control"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold flex items-center gap-1.5">
                <MessageSquareText className="w-3.5 h-3.5 text-emerald-500" />
                Texto da Mensagem Padrão *
              </label>
              <div className="flex flex-wrap gap-1">
                {[
                  "{titular}",
                  "{cliente}",
                  "{cns}",
                  "{endereco}",
                  "{competencia}",
                  "{codigo_relatorio}",
                  "{estacoes_protegidas}",
                  "{sla_suporte}",
                  "{hash}",
                ].map((tok) => (
                  <button
                    key={tok}
                    type="button"
                    onClick={() => setWaBody((prev) => appendPlaceholder(prev, tok))}
                    className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 font-mono text-[10px] hover:bg-emerald-500/25 cursor-pointer"
                  >
                    {tok}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              data-lenis-prevent
              rows={4}
              required
              value={waBody}
              onChange={(e) => setWaBody(e.target.value)}
              className="w-full theme-input p-3.5 text-xs leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer select-none">
              <input
                type="checkbox"
                checked={waIsDefault}
                onChange={(e) => setWaIsDefault(e.target.checked)}
                className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
              />
              <span>Definir como modelo padrão principal para envios rápidos</span>
            </label>

            <button type="submit" disabled={savingWa} className="ui-btn theme-accent-bg">
              <Check className="w-4 h-4" />
              {savingWa
                ? "Salvando..."
                : editingWaId
                  ? "Atualizar Mensagem Padrão"
                  : "Salvar Modelo de Mensagem"}
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {whatsappTemplates.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-2xl theme-pill interactive-card flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold leading-snug">{item.name}</h3>
                      {item.is_default && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-bold uppercase">
                          <Star className="w-2.5 h-2.5 fill-emerald-400" /> Padrão
                        </span>
                      )}
                    </div>
                    {item.description && (
                      <p className="text-[11px] theme-text-muted">{item.description}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditWhatsappTemplate(item)}
                      className="ui-btn ui-btn-sm ui-btn-secondary px-2"
                      title="Editar mensagem padrão"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteWhatsappTemplate(item)}
                      className="ui-btn ui-btn-sm ui-btn-secondary px-2 hover:bg-red-500/20 text-red-500"
                      title="Excluir mensagem padrão"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <pre
                  className="p-3 rounded-xl bg-black/20 border text-[11px] font-sans whitespace-pre-wrap leading-relaxed"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  {item.message_body}
                </pre>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Modal de Pré-Visualização Ampliada A4 do Timbrado */}
      <AnimatePresence>
        {previewModalLh && (
          <motion.div
            role="dialog"
            aria-modal="true"
            data-lenis-prevent
            variants={modalBackdropVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPreviewModalLh(null);
            }}
            className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
          >
            <motion.div
              variants={modalPanelVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              style={{
                backgroundColor: "var(--bg-surface-strong)",
                borderColor: "var(--border-strong)",
              }}
              className="squircle-card max-w-lg w-full p-5 space-y-4 border shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold">{previewModalLh.name}</h3>
                  <p className="text-[11px] font-mono theme-text-muted">
                    Margem Topo: {previewModalLh.margin_top_mm}mm • Margem Base:{" "}
                    {previewModalLh.margin_bottom_mm}mm
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewModalLh(null)}
                  className="h-8 w-8 rounded-xl theme-nav-inactive flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex justify-center">
                <div className="relative w-full max-w-[340px] aspect-[210/297] rounded-xl overflow-hidden border bg-white shadow-xl">
                  <img
                    src={previewModalLh.image_data}
                    alt={previewModalLh.name}
                    className="absolute inset-0 w-full h-full object-fill"
                  />
                  <div
                    style={{
                      top: `${(previewModalLh.margin_top_mm / 297) * 100}%`,
                      bottom: `${(previewModalLh.margin_bottom_mm / 297) * 100}%`,
                      left: `${(15 / 210) * 100}%`,
                      right: `${(15 / 210) * 100}%`,
                    }}
                    className="absolute border border-dashed border-orange-500/85 bg-white/75 p-3 flex flex-col justify-between text-slate-900 pointer-events-none"
                  >
                    <div className="space-y-2">
                      <div className="border-b-2 border-orange-500 pb-1.5 flex justify-between items-end">
                        <div>
                          <div className="text-[10px] font-black">1º Registro de Imóveis</div>
                          <div className="text-[7px] text-slate-500">
                            Relatório Executivo de Auditoria, Segurança &amp; Continuidade
                          </div>
                        </div>
                        <div className="text-[7px] text-right font-mono">
                          Competência: <strong className="text-orange-600">2026-12</strong>
                        </div>
                      </div>
                      <div className="p-2 rounded bg-slate-50 border border-slate-200 text-[7px] text-slate-600">
                        Área útil do relatório respeitando as margens configuradas sem sobrepor a
                        arte do timbrado.
                      </div>
                    </div>
                    <div className="text-[7px] font-mono text-right text-slate-700 font-bold">
                      Página 1 de 5
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}