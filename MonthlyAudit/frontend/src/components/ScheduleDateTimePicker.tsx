import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Calendar, Clock, Minus, Plus } from "lucide-react";

interface DayOfMonthPickerProps {
  value: string;
  onChange: (day: string) => void;
}

const QUICK_DAYS = [1, 5, 10, 15, 20];

export function DayOfMonthPicker({ value, onChange }: DayOfMonthPickerProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = Math.min(28, Math.max(1, Number(value) || 1));

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="w-full ui-control flex items-center justify-between gap-2 cursor-pointer"
      >
        <span className="font-semibold tabular-nums-strict">
          Dia {String(current).padStart(2, "0")}
        </span>
        <Calendar className="w-4 h-4 theme-accent-text shrink-0" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            data-lenis-prevent
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 8, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            style={{
              backgroundColor: "var(--bg-surface-strong)",
              borderColor: "var(--border-subtle)",
            }}
            className="absolute right-0 sm:left-0 z-50 w-64 rounded-2xl border shadow-2xl p-3 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-wider theme-text-muted">
                Dia do Envio (1–28)
              </span>
              <span className="text-xs font-mono font-bold theme-accent-text">
                Todo dia {String(current).padStart(2, "0")}
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => {
                const selected = day === current;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => {
                      onChange(String(day));
                      setOpen(false);
                    }}
                    className={`h-8 rounded-lg text-xs font-mono font-semibold transition cursor-pointer tabular-nums-strict ${
                      selected
                        ? "theme-accent-bg shadow"
                        : "hover:bg-[var(--bg-hover)] theme-text-primary"
                    }`}
                  >
                    {String(day).padStart(2, "0")}
                  </button>
                );
              })}
            </div>

            <div
              className="pt-2 border-t flex flex-wrap gap-1.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {QUICK_DAYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    onChange(String(d));
                    setOpen(false);
                  }}
                  className="px-2 py-1 rounded-lg theme-pill text-[10px] font-mono hover:border-[var(--accent)] cursor-pointer"
                >
                  Dia {String(d).padStart(2, "0")}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface TimeSlotPickerProps {
  value: string;
  onChange: (time: string) => void;
}

const QUICK_TIMES = ["08:00", "09:00", "10:00", "14:00", "16:00", "18:00"];

export function TimeSlotPicker({ value, onChange }: TimeSlotPickerProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const [hRaw, mRaw] = (value || "08:00").split(":");
  const hour = Math.min(23, Math.max(0, Number(hRaw) || 0));
  const minute = Math.min(59, Math.max(0, Number(mRaw) || 0));

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const update = (newH: number, newM: number) => {
    const h = ((newH % 24) + 24) % 24;
    const m = ((newM % 60) + 60) % 60;
    onChange(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="w-full ui-control flex items-center justify-between gap-2 cursor-pointer"
      >
        <span className="font-semibold tabular-nums-strict">
          {String(hour).padStart(2, "0")}:{String(minute).padStart(2, "0")}
        </span>
        <Clock className="w-4 h-4 theme-accent-text shrink-0" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            data-lenis-prevent
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 8, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            style={{
              backgroundColor: "var(--bg-surface-strong)",
              borderColor: "var(--border-subtle)",
            }}
            className="absolute right-0 z-50 w-64 rounded-2xl border shadow-2xl p-3.5 space-y-3.5"
          >
            <div className="text-[10px] font-mono uppercase tracking-wider theme-text-muted">
              Horário de Envio (BRT)
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-2 rounded-xl theme-pill flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => update(hour - 1, minute)}
                  className="w-7 h-7 rounded-lg hover:bg-[var(--bg-hover)] flex items-center justify-center cursor-pointer"
                  aria-label="Diminuir hora"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <div className="text-center">
                  <div className="text-base font-black font-mono tabular-nums-strict">
                    {String(hour).padStart(2, "0")}
                  </div>
                  <div className="text-[9px] font-mono uppercase theme-text-muted">Hora</div>
                </div>
                <button
                  type="button"
                  onClick={() => update(hour + 1, minute)}
                  className="w-7 h-7 rounded-lg hover:bg-[var(--bg-hover)] flex items-center justify-center cursor-pointer"
                  aria-label="Aumentar hora"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="p-2 rounded-xl theme-pill flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => update(hour, minute - 15)}
                  className="w-7 h-7 rounded-lg hover:bg-[var(--bg-hover)] flex items-center justify-center cursor-pointer"
                  aria-label="Diminuir minutos"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <div className="text-center">
                  <div className="text-base font-black font-mono tabular-nums-strict">
                    {String(minute).padStart(2, "0")}
                  </div>
                  <div className="text-[9px] font-mono uppercase theme-text-muted">Min</div>
                </div>
                <button
                  type="button"
                  onClick={() => update(hour, minute + 15)}
                  className="w-7 h-7 rounded-lg hover:bg-[var(--bg-hover)] flex items-center justify-center cursor-pointer"
                  aria-label="Aumentar minutos"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div
              className="pt-2 border-t grid grid-cols-3 gap-1.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {QUICK_TIMES.map((t) => {
                const active =
                  t === `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      onChange(t);
                      setOpen(false);
                    }}
                    className={`py-1.5 rounded-lg text-xs font-mono font-semibold transition cursor-pointer tabular-nums-strict ${
                      active ? "theme-accent-bg" : "theme-pill hover:border-[var(--accent)]"
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}