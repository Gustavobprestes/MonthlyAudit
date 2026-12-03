import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookmarkCheck,
  Check,
  Eye,
  FileImage,
  Filter,
  HardDrive,
  ImagePlus,
  Pencil,
  Plus,
  Search,
  Shield,
  Ticket,
  Trash2,
  UserCog,
  X,
} from "lucide-react";
import { AnimatedSelect } from "../../../components/AnimatedSelect";
import { EmptyAuditStudioIllustration } from "../../../components/SoftlanSystemIcons";
import {
  modalBackdropVariants,
  modalPanelVariants,
  pageTransitionVariants,
} from "../../../lib/motion";
import { normalizeSearch } from "../constants";
import type {
  ClientMapping,
  ManagedUser,
  PdfLetterhead,
  ReportTemplate,
} from "../../../types/audit";

interface AdminTabProps {
  clients: ClientMapping[];
  templates: ReportTemplate[];
  letterheads: PdfLetterhead[];
  managedUsers: ManagedUser[];
  onNotify: (msg: string, tone?: "success" | "error" | "warning" | "info") => void;
  onOpenAudit: (clientId: string) => void;
  onCreateClient: () => void;
  onEditClient: (client: ClientMapping) => void;
  onDeleteClient: (client: ClientMapping) => void;
  onUpdateTemplate: (
    tpl: ReportTemplate,
    updates: {
      name: string;
      letterhead_id: number | null;
      default_executive_summary: string;
    }
  ) => Promise<void>;
  onDeleteTemplate: (tpl: ReportTemplate) => Promise<void>;
  onCreateLetterhead: (payload: {
    name: string;
    image_data: string;
    margin_top_mm: number;
    margin_bottom_mm: number;
    hide_default_header: boolean;
    hide_default_footer: boolean;
  }) => Promise<void>;
  onDeleteLetterhead: (lh: PdfLetterhead) => Promise<void>;
  onRoleToggle: (targetUser: ManagedUser, newRole: "admin" | "user") => void;
}

/** Normaliza qualquer imagem para folha A4 exata (1240x1754) sem distorção e estima margens seguras */
function normalizeLetterheadToA4(dataUrl: string): Promise<{
  normalizedDataUrl: string;
  suggestedTopMm: number;
  suggestedBottomMm: number;
}> {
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
        resolve({ normalizedDataUrl: dataUrl, suggestedTopMm: 36, suggestedBottomMm: 24 });
        return;
      }

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, targetW, targetH);

      const scale = Math.min(targetW / img.width, targetH / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const offsetX = (targetW - drawW) / 2;
      const offsetY = (targetH - drawH) / 2;
      ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

      // Analisa faixas superior e inferior para sugerir margens que não colidam com o logo/rodapé
      let suggestedTopMm = 36;
      let suggestedBottomMm = 24;
      try {
        const pixels = ctx.getImageData(0, 0, targetW, targetH).data;
        const rowHasArt = (y: number) => {
          let nonWhite = 0;
          const step = 8;
          for (let x = 24; x < targetW - 24; x += step) {
            const idx = (y * targetW + x) * 4;
            const r = pixels[idx];
            const g = pixels[idx + 1];
            const b = pixels[idx + 2];
            const a = pixels[idx + 3];
            if (a > 30 && (r < 242 || g < 242 || b < 242)) {
              nonWhite++;
            }
          }
          return nonWhite >= 6;
        };

        // Varre topo (até 26% da folha = ~77mm) encontrando onde termina a faixa de cabeçalho
        let lastHeaderY = Math.round((32 / 297) * targetH);
        const topLimit = Math.round(targetH * 0.24);
        let sawHeaderArt = false;
        for (let y = 8; y < topLimit; y += 4) {
          if (rowHasArt(y)) {
            sawHeaderArt = true;
            lastHeaderY = y;
          } else if (sawHeaderArt && y - lastHeaderY > 28) {
            break;
          }
        }
        if (sawHeaderArt) {
          suggestedTopMm = Math.min(65, Math.max(24, Math.round((lastHeaderY / targetH) * 297) + 6));
        }

        // Varre base (últimos 18% da folha) encontrando onde começa o rodapé
        let firstFooterY = targetH - Math.round((22 / 297) * targetH);
        const bottomStart = Math.round(targetH * 0.82);
        let sawFooterArt = false;
        for (let y = targetH - 8; y > bottomStart; y -= 4) {
          if (rowHasArt(y)) {
            sawFooterArt = true;
            firstFooterY = y;
          } else if (sawFooterArt && firstFooterY - y > 28) {
            break;
          }
        }
        if (sawFooterArt) {
          const footerHeightMm = Math.round(((targetH - firstFooterY) / targetH) * 297);
          suggestedBottomMm = Math.min(48, Math.max(18, footerHeightMm + 6));
        }
      } catch {
        // Fallback silencioso se o navegador restringir getImageData
      }

      const normalizedDataUrl = canvas.toDataURL("image/jpeg", 0.92);
      resolve({ normalizedDataUrl, suggestedTopMm, suggestedBottomMm });
    };
    img.onerror = () => reject(new Error("Não foi possível processar a imagem enviada."));
    img.src = dataUrl;
  });
}

function LetterheadA4Preview({
  imageData,
  marginTopMm,
  marginBottomMm,
  hideDefaultHeader,
}: {
  imageData: string;
  marginTopMm: number;
  marginBottomMm: number;
  hideDefaultHeader: boolean;
}) {
  const topPct = (marginTopMm / 297) * 100;
  const bottomPct = (marginBottomMm / 297) * 100;
  const sidePct = (14 / 210) * 100;

  return (
    <div className="relative w-full aspect-[210/297] rounded-xl overflow-hidden border border-white/15 bg-white shadow-xl select-none">
      <img
        src={imageData}
        alt="Pré-visualização A4 do papel timbrado"
        className="absolute inset-0 w-full h-full object-fill"
      />

      {/* Área útil simulada (respeitando exatamente as margens configuradas) */}
      <div
        style={{
          top: `${topPct}%`,
          bottom: `${bottomPct}%`,
          left: `${sidePct}%`,
          right: `${sidePct}%`,
        }}
        className="absolute border border-dashed border-orange-500/80 bg-white/55 rounded-sm p-2 flex flex-col gap-1.5 overflow-hidden"
      >
        {hideDefaultHeader ? (
          <div className="border-b-2 border-orange-500 pb-1 flex items-end justify-between gap-2">
            <div className="space-y-0.5">
              <div className="h-2 w-24 rounded bg-slate-900/85" />
              <div className="h-1 w-20 rounded bg-slate-500/70" />
            </div>
            <div className="h-1.5 w-12 rounded bg-orange-500/85" />
          </div>
        ) : (
          <div className="rounded bg-slate-900/90 border-b-2 border-orange-500 p-1.5 flex justify-between items-center">
            <div className="h-2 w-14 rounded bg-white/90" />
            <div className="h-1.5 w-12 rounded bg-orange-400/90" />
          </div>
        )}

        <div className="grid grid-cols-3 gap-1 pt-0.5">
          <div className="h-5 rounded bg-slate-200/90 border-t-2 border-emerald-500" />
          <div className="h-5 rounded bg-slate-200/90 border-t-2 border-orange-500" />
          <div className="h-5 rounded bg-slate-200/90 border-t-2 border-sky-500" />
        </div>

        <div className="space-y-1 pt-1">
          <div className="h-1.5 w-full rounded bg-slate-800/75" />
          <div className="h-1.5 w-11/12 rounded bg-slate-400/70" />
          <div className="h-1.5 w-10/12 rounded bg-slate-400/60" />
          <div className="h-1.5 w-full rounded bg-slate-400/50" />
        </div>
      </div>

      {/* Etiquetas das margens */}
      <span className="absolute top-1 right-1.5 px-1.5 py-0.5 rounded bg-black/75 text-white text-[9px] font-mono">
        Topo {marginTopMm}mm
      </span>
      <span className="absolute bottom-1 right-1.5 px-1.5 py-0.5 rounded bg-black/75 text-white text-[9px] font-mono">
        Base {marginBottomMm}mm
      </span>
    </div>
  );
}

export function AdminTab({
  clients,
  templates,
  letterheads,
  managedUsers,
  onNotify,
  onOpenAudit,
  onCreateClient,
  onEditClient,
  onDeleteClient,
  onUpdateTemplate,
  onDeleteTemplate,
  onCreateLetterhead,
  onDeleteLetterhead,
  onRoleToggle,
}: AdminTabProps) {
  const [adminEcoSearch, setAdminEcoSearch] = useState("");
  const [adminCnjOnly, setAdminCnjOnly] = useState(false);

  const [editingTplId, setEditingTplId] = useState<number | null>(null);
  const [tplNameDraft, setTplNameDraft] = useState("");
  const [tplLetterheadDraft, setTplLetterheadDraft] = useState<string>("");
  const [tplSummaryDraft, setTplSummaryDraft] = useState("");
  const [savingTpl, setSavingTpl] = useState(false);

  // Estado de Novo Papel Timbrado
  const lhFileRef = useRef<HTMLInputElement>(null);
  const [lhName, setLhName] = useState("");
  const [lhImage, setLhImage] = useState("");
  const [lhMarginTop, setLhMarginTop] = useState(36);
  const [lhMarginBottom, setLhMarginBottom] = useState(24);
  const [lhHideHeader, setLhHideHeader] = useState(true);
  const [lhHideFooter, setLhHideFooter] = useState(true);
  const [savingLh, setSavingLh] = useState(false);

  // Modal de Pré-visualização de Timbrado Salvo
  const [previewLetterhead, setPreviewLetterhead] = useState<PdfLetterhead | null>(null);

  useEffect(() => {
    if (!previewLetterhead) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewLetterhead(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [previewLetterhead]);

  const filteredAdminClients = useMemo(() => {
    const term = normalizeSearch(adminEcoSearch);
    return clients.filter((c) => {
      if (adminCnjOnly && !c.is_cartorio) return false;
      if (!term) return true;
      const haystack = normalizeSearch(
        `${c.display_name} ${c.glpi_entity_id} ${c.bitdefender_company_id || ""} ${c.zabbix_host_slug || ""}`
      );
      return term.split(/\s+/).every((token) => haystack.includes(token));
    });
  }, [clients, adminEcoSearch, adminCnjOnly]);

  const startEditTemplate = (tpl: ReportTemplate) => {
    setEditingTplId(tpl.id);
    setTplNameDraft(tpl.name);
    setTplLetterheadDraft(tpl.letterhead_id ? String(tpl.letterhead_id) : "");
    setTplSummaryDraft(tpl.default_executive_summary || "");
  };

  const confirmEditTemplate = async (tpl: ReportTemplate) => {
    if (!tplNameDraft.trim()) return;
    setSavingTpl(true);
    try {
      await onUpdateTemplate(tpl, {
        name: tplNameDraft.trim(),
        letterhead_id: tplLetterheadDraft ? Number(tplLetterheadDraft) : null,
        default_executive_summary: tplSummaryDraft.trim(),
      });
      setEditingTplId(null);
    } finally {
      setSavingTpl(false);
    }
  };

  const handleLetterheadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      onNotify("Selecione uma imagem PNG, JPG ou WebP (formato A4 recomendado).", "warning");
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      onNotify("A imagem do papel timbrado deve ter no máximo 6 MB.", "warning");
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const rawUrl = String(reader.result || "");
        const { normalizedDataUrl, suggestedTopMm, suggestedBottomMm } =
          await normalizeLetterheadToA4(rawUrl);
        setLhImage(normalizedDataUrl);
        setLhMarginTop(suggestedTopMm);
        setLhMarginBottom(suggestedBottomMm);
        if (!lhName.trim()) {
          setLhName(file.name.replace(/\.[^.]+$/, ""));
        }
        onNotify(
          `Arte ajustada para A4 automaticamente (margens sugeridas: ${suggestedTopMm}mm topo / ${suggestedBottomMm}mm base).`,
          "info"
        );
      } catch {
        onNotify("Não foi possível processar a imagem enviada.", "error");
      }
    };
    reader.readAsDataURL(file);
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
      setLhImage("");
      setLhMarginTop(36);
      setLhMarginBottom(24);
      setLhHideHeader(true);
      setLhHideFooter(true);
    } finally {
      setSavingLh(false);
    }
  };

  const getLetterheadName = (id?: number | null) =>
    id ? letterheads.find((lh) => lh.id === id)?.name || `Timbrado #${id}` : null;

  return (
    <>
      <motion.div
        key="tab-admin"
        variants={pageTransitionVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        className="space-y-6 w-full"
      >
        {/* 1. Ecossistemas */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold">Gestão de Ecossistemas (Banco de Dados)</h2>
              <p className="text-xs theme-text-muted">
                Crie, pesquise, edite ou exclua vínculos entre GLPI, Bitdefender e Zabbix.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-4 h-4 theme-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={adminEcoSearch}
                  onChange={(e) => setAdminEcoSearch(e.target.value)}
                  placeholder="Filtrar ecossistema, ID ou slug..."
                  className="ui-control !pl-10 w-full sm:w-64"
                />
              </div>

              <button
                type="button"
                onClick={() => setAdminCnjOnly((prev) => !prev)}
                className={`ui-btn ${adminCnjOnly ? "theme-accent-bg" : "ui-btn-secondary"}`}
              >
                <Filter className="w-4 h-4" />
                Serventias CNJ
              </button>

              <button type="button" onClick={onCreateClient} className="ui-btn theme-accent-bg">
                <Plus className="w-4 h-4" />
                Criar Novo Ecossistema
              </button>
            </div>
          </div>

          {filteredAdminClients.length === 0 ? (
            <div className="squircle-card p-10 text-center space-y-3">
              <EmptyAuditStudioIllustration />
              <p className="text-sm theme-text-muted">
                Nenhum ecossistema encontrado com os filtros atuais.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
              {filteredAdminClients.map((c) => (
                <div
                  key={c.id}
                  className="squircle-card scroll-card interactive-card p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold leading-snug">{c.display_name}</h3>
                      {c.is_cartorio && (
                        <span className="px-2 py-0.5 rounded-full theme-pill theme-accent-text text-[10px] font-bold uppercase shrink-0">
                          CNJ
                        </span>
                      )}
                    </div>

                    <div className="space-y-1 text-xs font-mono theme-text-muted tabular-nums-strict">
                      <div className="flex items-center gap-2">
                        <Ticket className="w-3.5 h-3.5 theme-accent-text shrink-0" />
                        <span>GLPI Entity: #{c.glpi_entity_id}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Shield className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span className="truncate">
                          Bitdefender: {c.bitdefender_company_id || "Não vinculado"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <HardDrive className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                        <span className="truncate">Zabbix: {c.zabbix_host_slug || "Não vinculado"}</span>
                      </div>
                    </div>
                  </div>

                  <div
                    className="pt-3 border-t flex items-center justify-between"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenAudit(String(c.id))}
                      className="text-xs font-bold theme-accent-text hover:underline cursor-pointer"
                    >
                      Abrir no Estúdio →
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onEditClient(c)}
                        className="ui-btn ui-btn-sm ui-btn-secondary px-2.5"
                        title="Editar ecossistema"
                        aria-label="Editar ecossistema"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteClient(c)}
                        className="ui-btn ui-btn-sm ui-btn-secondary px-2.5 hover:bg-red-500/20 text-red-500"
                        title="Excluir ecossistema"
                        aria-label="Excluir ecossistema"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 2. Papéis Timbrados (PDF A4) com Normalização e Pré-visualização ao Vivo */}
        <section className="squircle-card scroll-card p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <FileImage className="w-5 h-5 theme-accent-text" />
              Papéis Timbrados para Relatórios PDF ({letterheads.length})
            </h2>
            <p className="text-xs theme-text-muted">
              A imagem é ajustada automaticamente para proporção A4 e você pode conferir as margens
              de segurança antes de salvar.
            </p>
          </div>

          <form
            onSubmit={handleSaveLetterhead}
            className="p-4 sm:p-5 rounded-2xl theme-pill grid lg:grid-cols-12 gap-5 items-start"
          >
            <div className="lg:col-span-8 space-y-4">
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
                    placeholder="Ex: Timbrado Oficial Softlan TI"
                    className="w-full ui-control"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold mb-1.5">Margem Topo (mm)</label>
                  <input
                    type="number"
                    min={10}
                    max={80}
                    value={lhMarginTop}
                    onChange={(e) => setLhMarginTop(Number(e.target.value))}
                    className="w-full ui-control font-mono"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold mb-1.5">Margem Rodapé (mm)</label>
                  <input
                    type="number"
                    min={10}
                    max={60}
                    value={lhMarginBottom}
                    onChange={(e) => setLhMarginBottom(Number(e.target.value))}
                    className="w-full ui-control font-mono"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={lhHideHeader}
                    onChange={(e) => setLhHideHeader(e.target.checked)}
                    className="w-4 h-4 accent-[var(--accent)] rounded cursor-pointer"
                  />
                  <span>Substituir banner escuro padrão por cabeçalho enxuto</span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={lhHideFooter}
                    onChange={(e) => setLhHideFooter(e.target.checked)}
                    className="w-4 h-4 accent-[var(--accent)] rounded cursor-pointer"
                  />
                  <span>Ocultar texto de rodapé padrão (manter apenas nº da página)</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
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
                  {lhImage ? "Trocar Arte A4" : "Upload Papel Timbrado"}
                </button>

                <button
                  type="submit"
                  disabled={savingLh || !lhName.trim() || !lhImage}
                  className="ui-btn theme-accent-bg"
                >
                  <Plus className="w-4 h-4" />
                  {savingLh ? "Salvando..." : "Salvar Timbrado"}
                </button>
              </div>
            </div>

            {/* Pré-visualização A4 ao vivo */}
            <div className="lg:col-span-4 flex flex-col items-center">
              {lhImage ? (
                <div className="w-44 space-y-1.5">
                  <LetterheadA4Preview
                    imageData={lhImage}
                    marginTopMm={lhMarginTop}
                    marginBottomMm={lhMarginBottom}
                    hideDefaultHeader={lhHideHeader}
                  />
                  <p className="text-[10px] font-mono text-center theme-text-muted">
                    Área tracejada = onde o texto do PDF será impresso
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => lhFileRef.current?.click()}
                  className="w-44 aspect-[210/297] rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-2 p-4 text-center theme-text-muted hover:text-[var(--text-primary)] hover:border-[var(--accent)] transition cursor-pointer"
                  style={{ borderColor: "var(--border-strong)" }}
                >
                  <ImagePlus className="w-6 h-6 theme-accent-text" />
                  <span className="text-[11px] font-semibold">Pré-visualização A4</span>
                  <span className="text-[10px] opacity-80">Clique para enviar PNG/JPG</span>
                </button>
              )}
            </div>
          </form>

          {letterheads.length === 0 ? (
            <p className="text-xs theme-text-muted py-2">
              Nenhum papel timbrado cadastrado ainda. Envie uma imagem A4 acima para disponibilizá-la
              no Estúdio e nos Agendamentos.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
              {letterheads.map((lh) => (
                <div
                  key={lh.id}
                  className="p-3.5 rounded-2xl theme-pill interactive-card flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => setPreviewLetterhead(lh)}
                      title="Ampliar pré-visualização A4"
                      className="group relative w-16 aspect-[210/297] rounded-lg overflow-hidden border shrink-0 bg-white cursor-pointer"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <img
                        src={lh.image_data}
                        alt={lh.name}
                        className="w-full h-full object-cover"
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
                    <span>ID #{lh.id}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewLetterhead(lh)}
                        className="ui-btn ui-btn-sm ui-btn-secondary px-2"
                        title="Pré-visualizar papel timbrado"
                        aria-label="Pré-visualizar papel timbrado"
                      >
                        <Eye className="w-3.5 h-3.5 theme-accent-text" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLetterhead(lh)}
                        className="ui-btn ui-btn-sm ui-btn-secondary px-2 text-red-500 hover:bg-red-500/20"
                        title="Excluir papel timbrado"
                        aria-label="Excluir papel timbrado"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 3. Modelos de Relatório & Parecer Executivo Salvos */}
        <section className="squircle-card scroll-card p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <BookmarkCheck className="w-5 h-5 theme-accent-text" />
              Modelos de Relatório &amp; Parecer Executivo ({templates.length})
            </h2>
            <p className="text-xs theme-text-muted">
              Edite o nome, o papel timbrado vinculado, o parecer executivo padrão ou exclua modelos
              salvos no estúdio.
            </p>
          </div>

          {templates.length === 0 ? (
            <p className="text-xs theme-text-muted py-4">
              Nenhum modelo salvo ainda. Crie um no Estúdio de Auditoria para reutilizar pareceres,
              timbrados e filtros.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
              {templates.map((tpl) => {
                const isEditing = editingTplId === tpl.id;
                const linkedLh = getLetterheadName(tpl.letterhead_id);
                return (
                  <div
                    key={tpl.id}
                    className="p-4 rounded-2xl theme-pill interactive-card flex flex-col justify-between gap-3"
                  >
                    {isEditing ? (
                      <div className="space-y-3">
                        <input
                          type="text"
                          value={tplNameDraft}
                          onChange={(e) => setTplNameDraft(e.target.value)}
                          placeholder="Nome do modelo"
                          className="w-full ui-control"
                        />
                        <AnimatedSelect
                          value={tplLetterheadDraft}
                          onChange={setTplLetterheadDraft}
                          searchable={false}
                          placeholder="Sem papel timbrado (Padrão)"
                          options={[
                            { value: "", label: "Sem papel timbrado (Padrão)" },
                            ...letterheads.map((lh) => ({
                              value: String(lh.id),
                              label: lh.name,
                            })),
                          ]}
                        />
                        <textarea
                          data-lenis-prevent
                          rows={4}
                          value={tplSummaryDraft}
                          onChange={(e) => setTplSummaryDraft(e.target.value)}
                          placeholder="Parecer executivo padrão deste modelo..."
                          className="w-full theme-input p-3 text-xs leading-relaxed"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingTplId(null)}
                            className="ui-btn ui-btn-sm ui-btn-secondary"
                          >
                            <X className="w-3.5 h-3.5" /> Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={savingTpl}
                            onClick={() => confirmEditTemplate(tpl)}
                            className="ui-btn ui-btn-sm theme-accent-bg"
                          >
                            <Check className="w-3.5 h-3.5" />
                            {savingTpl ? "Salvando..." : "Salvar"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-bold">{tpl.name}</h3>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditTemplate(tpl)}
                              className="ui-btn ui-btn-sm ui-btn-secondary px-2"
                              title="Editar modelo"
                              aria-label="Editar modelo"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTemplate(tpl)}
                              className="ui-btn ui-btn-sm ui-btn-secondary px-2 hover:bg-red-500/20 text-red-500"
                              title="Excluir modelo"
                              aria-label="Excluir modelo"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {linkedLh && (
                          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-400 text-[10px] font-semibold">
                            <FileImage className="w-3 h-3" />
                            Timbrado: {linkedLh}
                          </div>
                        )}

                        <p className="text-xs theme-text-muted line-clamp-3 leading-relaxed">
                          {tpl.default_executive_summary || "Sem parecer executivo padrão definido."}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 4. Permissões de Usuários */}
        <section className="squircle-card scroll-card p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <UserCog className="w-5 h-5 theme-accent-text" />
              Permissões de Usuários
            </h2>
            <p className="text-xs theme-text-muted">
              Usuários padrão emitem relatórios. Administradores gerenciam ecossistemas e acessos.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead
                className="border-b theme-text-muted font-mono text-[10px] uppercase"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <tr>
                  <th className="py-2.5 pr-4">Usuário</th>
                  <th className="py-2.5 pr-4">E-mail Corporativo</th>
                  <th className="py-2.5 pr-4">Nível de Acesso</th>
                  <th className="py-2.5 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-current/10">
                {managedUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-[var(--bg-hover)] transition-colors">
                    <td className="py-3 pr-4 font-bold whitespace-nowrap">{u.name}</td>
                    <td className="py-3 pr-4 font-mono theme-text-muted whitespace-nowrap">
                      {u.email}
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                          u.role === "admin" ? "theme-accent-bg" : "theme-pill"
                        }`}
                      >
                        {u.role === "admin" ? "Administrador" : "Usuário Emissor"}
                      </span>
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      {u.is_env_locked ? (
                        <span className="text-[11px] font-mono theme-text-muted">
                          Root Admin Protegido
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onRoleToggle(u, u.role === "admin" ? "user" : "admin")}
                          className="ui-btn ui-btn-sm ui-btn-secondary"
                        >
                          {u.role === "admin" ? "Alterar para Usuário" : "Promover a Admin"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </motion.div>

      {/* Modal de Pré-visualização A4 do Papel Timbrado */}
      <AnimatePresence>
        {previewLetterhead && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Pré-visualização ${previewLetterhead.name}`}
            data-lenis-prevent
            variants={modalBackdropVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPreviewLetterhead(null);
            }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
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
              className="w-full max-w-lg max-h-[92svh] overflow-y-auto overscroll-contain rounded-3xl border shadow-2xl p-5 sm:p-6 space-y-4 theme-text-primary"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold">{previewLetterhead.name}</h3>
                  <p className="text-[11px] font-mono theme-text-muted">
                    Folha A4 • Margem Topo: {previewLetterhead.margin_top_mm}mm • Base:{" "}
                    {previewLetterhead.margin_bottom_mm}mm
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewLetterhead(null)}
                  className="h-9 w-9 flex items-center justify-center rounded-xl theme-nav-inactive cursor-pointer"
                  aria-label="Fechar pré-visualização"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="max-w-[360px] mx-auto">
                <LetterheadA4Preview
                  imageData={previewLetterhead.image_data}
                  marginTopMm={previewLetterhead.margin_top_mm}
                  marginBottomMm={previewLetterhead.margin_bottom_mm}
                  hideDefaultHeader={previewLetterhead.hide_default_header}
                />
              </div>

              <p className="text-[11px] text-center theme-text-muted">
                O retângulo tracejado em laranja indica exatamente a área segura onde o conteúdo do
                relatório PDF será posicionado sobre o timbrado.
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}