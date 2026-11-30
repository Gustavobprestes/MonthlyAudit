import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";

const MONTHS = [
  { num: "01", short: "Jan", full: "Janeiro" },
  { num: "02", short: "Fev", full: "Fevereiro" },
  { num: "03", short: "Mar", full: "Março" },
  { num: "04", short: "Abr", full: "Abril" },
  { num: "05", short: "Mai", full: "Maio" },
  { num: "06", short: "Jun", full: "Junho" },
  { num: "07", short: "Jul", full: "Julho" },
  { num: "08", short: "Ago", full: "Agosto" },
  { num: "09", short: "Set", full: "Setembro" },
  { num: "10", short: "Out", full: "Outubro" },
  { num: "11", short: "Nov", full: "Novembro" },
  { num: "12", short: "Dez", full: "Dezembro" },
];

const POPOVER_EASE = [0.16, 1, 0.3, 1] as const;

interface MonthYearPickerProps {
  value: string; // "YYYY-MM"
  onChange: (value: string) => void;
}

export function MonthYearPicker({ value, onChange }: MonthYearPickerProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const [selectedYearStr, selectedMonthStr] = value.split("-");
  const [viewYear, setViewYear] = useState<number>(
    () => Number(selectedYearStr) || new Date().getFullYear()
  );

  useEffect(() => {
    const yr = Number(value.split("-")[0]);
    if (yr) setViewYear(yr);
  }, [value]);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const currentMonthObj = MONTHS.find((m) => m.num === selectedMonthStr);
  const displayLabel = currentMonthObj
    ? `${currentMonthObj.full} de ${selectedYearStr}`
    : value;

  return (
    <div ref={wrapperRef} className="relative w-full">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full ui-control flex items-center justify-between gap-3 text-left cursor-pointer"
      >
        <span className="font-semibold truncate tabular-nums-strict">
          {displayLabel}
        </span>
        <Calendar className="w-4 h-4 theme-accent-text shrink-0" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Selecionar mês e ano"
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 6, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            transition={{ duration: 0.22, ease: POPOVER_EASE }}
            style={{
              backgroundColor: "var(--bg-surface-strong)",
              borderColor: "var(--border-subtle)",
            }}
            className="absolute left-0 right-0 sm:w-76 z-50 mt-1 rounded-2xl border shadow-2xl p-4 space-y-3"
          >
            {/* Navegador de Ano */}
            <div
              className="flex items-center justify-between pb-2.5 border-b"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <button
                type="button"
                onClick={() => setViewYear((y) => y - 1)}
                className="h-9 w-9 flex items-center justify-center rounded-xl theme-nav-inactive cursor-pointer transition-colors"
                aria-label="Ano anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-brand font-bold text-sm tabular-nums-strict">
                {viewYear}
              </span>
              <button
                type="button"
                onClick={() => setViewYear((y) => y + 1)}
                className="h-9 w-9 flex items-center justify-center rounded-xl theme-nav-inactive cursor-pointer transition-colors"
                aria-label="Próximo ano"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Grade de 12 Meses */}
            <div className="grid grid-cols-3 gap-1.5">
              {MONTHS.map((m) => {
                const isSelected =
                  String(viewYear) === selectedYearStr &&
                  m.num === selectedMonthStr;
                return (
                  <button
                    key={m.num}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      onChange(`${viewYear}-${m.num}`);
                      setOpen(false);
                    }}
                    className={`min-h-9 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      isSelected ? "theme-accent-bg" : "theme-nav-inactive"
                    }`}
                  >
                    {m.short}
                  </button>
                );
              })}
            </div>

            {/* Atalho Mês Atual */}
            <div
              className="pt-2.5 border-t flex justify-between items-center text-[11px]"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  const cur = `${now.getFullYear()}-${String(
                    now.getMonth() + 1
                  ).padStart(2, "0")}`;
                  onChange(cur);
                  setOpen(false);
                }}
                className="font-semibold theme-accent-text hover:underline cursor-pointer py-1"
              >
                Mês Atual
              </button>
              <span className="font-mono theme-text-muted tabular-nums-strict">
                {value}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}