import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Search, Check } from "lucide-react";

const DROPDOWN_EASE = [0.16, 1, 0.3, 1] as const;

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface AnimatedSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  searchable?: boolean;
  disabled?: boolean;
}

export function AnimatedSelect({
  value,
  onChange,
  options,
  placeholder = "Selecione uma opção...",
  searchable = true,
  disabled = false,
}: AnimatedSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrapperRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  const filtered = query.trim()
    ? options.filter(
        (o) =>
          o.label.toLowerCase().includes(query.toLowerCase()) ||
          (o.sublabel && o.sublabel.toLowerCase().includes(query.toLowerCase()))
      )
    : options;

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={wrapperRef} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => !prev);
          setQuery("");
        }}
        className="w-full ui-control flex items-center justify-between gap-3 text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <span className="truncate">
          {selected ? (
            <span className="font-semibold">{selected.label}</span>
          ) : (
            <span className="theme-text-muted">{placeholder}</span>
          )}
        </span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.22, ease: DROPDOWN_EASE }}
          className="theme-text-muted shrink-0"
        >
          <ChevronDown className="w-4 h-4" />
        </motion.span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="listbox"
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 6, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.2, ease: DROPDOWN_EASE }}
            style={{
              backgroundColor: "var(--bg-surface-strong)",
              borderColor: "var(--border-subtle)",
            }}
            className="absolute left-0 right-0 z-50 mt-1 rounded-2xl border shadow-2xl overflow-hidden"
          >
            {searchable && (
              <div
                className="p-2.5 border-b flex items-center gap-2"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <Search className="w-4 h-4 theme-accent-text shrink-0 ml-1" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filtrar por nome..."
                  aria-label="Filtrar opções"
                  className="w-full bg-transparent text-xs focus:outline-none py-1 text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
                />
              </div>
            )}

            <div
              data-lenis-prevent
              className="max-h-60 overflow-y-auto overscroll-contain p-1.5 space-y-0.5"
            >
              {filtered.length === 0 ? (
                <div className="px-3 py-5 text-center text-xs theme-text-muted">
                  Nenhum registro encontrado.
                </div>
              ) : (
                filtered.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`w-full min-h-10 flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-[var(--bg-hover)] font-bold"
                          : "hover:bg-[var(--bg-hover)]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{opt.label}</div>
                        {opt.sublabel && (
                          <div className="text-[10px] font-mono theme-text-muted truncate mt-0.5 tabular-nums-strict">
                            {opt.sublabel}
                          </div>
                        )}
                      </div>
                      {isSelected && (
                        <Check className="w-4 h-4 theme-accent-text shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}