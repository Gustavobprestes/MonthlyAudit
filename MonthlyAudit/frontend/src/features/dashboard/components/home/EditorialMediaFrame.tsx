import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Compass, Plus, X } from "lucide-react";

export interface MediaHotspot {
  id: string;
  xPercent: number;
  yPercent: number;
  label: string;
  metric: string;
  description: string;
  accentColor?: string;
}

interface EditorialMediaFrameProps {
  src: string;
  alt: string;
  caption?: string;
  tag?: string;
  aspectClass?: string;
  priority?: boolean;
  scrimPosition?: "bottom" | "left" | "subtle";
  hotspots?: MediaHotspot[];
  activeHotspotId?: string | null;
  onSelectHotspot?: (hotspotId: string | null) => void;
  onEnterImmersion?: () => void;
  immersionLabel?: string;
  interactiveTilt?: boolean;
  children?: React.ReactNode;
  className?: string;
}

const MAX_TILT_DEGREES = 3.2;

export const EditorialMediaFrame: React.FC<EditorialMediaFrameProps> = ({
  src,
  alt,
  caption,
  tag,
  aspectClass = "aspect-[4/3]",
  priority = false,
  scrimPosition = "bottom",
  hotspots = [],
  activeHotspotId,
  onSelectHotspot,
  onEnterImmersion,
  immersionLabel = "Entrar no Datacenter",
  interactiveTilt = true,
  children,
  className = "",
}) => {
  const frameRef = useRef<HTMLElement>(null);
  const rafRef = useRef<number>(0);
  const [hasError, setHasError] = useState(false);
  const [internalHotspotId, setInternalHotspotId] = useState<string | null>(
    hotspots[0]?.id ?? null
  );

  const isControlled = activeHotspotId !== undefined;
  const currentHotspotId = isControlled ? activeHotspotId : internalHotspotId;
  const activeHotspot = hotspots.find((h) => h.id === currentHotspotId) ?? null;

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleSelectHotspot = (
    event: React.MouseEvent<HTMLButtonElement>,
    id: string
  ) => {
    event.stopPropagation();
    const nextId = currentHotspotId === id ? null : id;
    if (!isControlled) setInternalHotspotId(nextId);
    onSelectHotspot?.(nextId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLElement>) => {
    if (!interactiveTilt) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const el = frameRef.current;
    if (!el || rafRef.current) return;

    const clientX = event.clientX;
    const clientY = event.clientY;

    rafRef.current = window.requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const px = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
        const py = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
        const rotY = (px - 0.5) * 2 * MAX_TILT_DEGREES;
        const rotX = (0.5 - py) * 2 * MAX_TILT_DEGREES;

        el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
        el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
        el.style.setProperty("--sheen-opacity", "1");
        el.style.transform = `perspective(1200px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
      }
      rafRef.current = 0;
    });
  };

  const handlePointerLeave = () => {
    const el = frameRef.current;
    if (!el) return;
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    el.style.setProperty("--sheen-opacity", "0");
    el.style.transform = "perspective(1200px) rotateX(0deg) rotateY(0deg)";
  };

  const scrimGradient =
    scrimPosition === "left"
      ? "linear-gradient(90deg, rgba(10, 12, 16, 0.72) 0%, rgba(10, 12, 16, 0.22) 56%, rgba(10, 12, 16, 0.08) 100%)"
      : scrimPosition === "subtle"
        ? "linear-gradient(180deg, rgba(10, 12, 16, 0.06) 0%, rgba(10, 12, 16, 0.36) 100%)"
        : "linear-gradient(180deg, rgba(10, 12, 16, 0.10) 0%, rgba(10, 12, 16, 0.22) 52%, rgba(10, 12, 16, 0.84) 100%)";

  return (
    <figure
      ref={frameRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={() => onEnterImmersion?.()}
      className={`editorial-media-shell group relative rounded-[22px] overflow-hidden border select-none ${
        onEnterImmersion ? "cursor-zoom-in" : ""
      } ${aspectClass} ${className}`}
      style={{
        borderColor: "var(--border-subtle)",
        backgroundColor: "var(--bg-surface-strong)",
      }}
    >
      {!hasError ? (
        <img
          src={src}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          onError={() => setHasError(true)}
          data-photo-parallax="true"
          className="w-full h-full object-cover scale-[1.06] transition-transform duration-700 ease-out group-hover:scale-[1.11] will-change-transform"
        />
      ) : (
        <div
          className="w-full h-full flex flex-col justify-end p-6"
          style={{
            background:
              "radial-gradient(circle at 75% 25%, color-mix(in oklch, var(--accent) 16%, transparent), transparent 60%), repeating-linear-gradient(90deg, color-mix(in oklch, var(--border-subtle) 55%, transparent) 0 1px, transparent 1px 44px), var(--bg-surface-strong)",
          }}
        >
          <span className="text-[11px] font-mono theme-text-muted">
            Asset editorial aguardando arquivo em <code>{src}</code>
          </span>
        </div>
      )}

      {/* Velatura neutra para legibilidade consistente */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: scrimGradient }}
      />

      {/* Luz especular sutil guiada pelo cursor */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: "var(--sheen-opacity, 0)",
          background:
            "radial-gradient(360px circle at var(--mx, 50%) var(--my, 50%), rgba(255, 255, 255, 0.16), transparent 68%)",
        }}
      />

      {/* Tag superior documental */}
      {tag && (
        <div className="absolute top-3.5 left-3.5 z-10 px-2.5 py-1 rounded-lg bg-slate-950/75 backdrop-blur-md border border-white/15 text-[10px] font-mono text-white/95 tracking-wide">
          {tag}
        </div>
      )}

      {/* Botão de Tour Espacial (quando habilitado) ou contador de pontos */}
      {onEnterImmersion ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEnterImmersion();
          }}
          className="absolute top-3.5 right-3.5 z-20 px-3 py-1.5 rounded-xl bg-slate-950/82 hover:bg-white hover:text-slate-950 backdrop-blur-md border border-white/25 text-[11px] font-mono font-bold text-white inline-flex items-center gap-1.5 shadow-lg transition-all duration-200 cursor-pointer"
        >
          <Compass className="w-3.5 h-3.5" />
          {immersionLabel}
        </button>
      ) : (
        hotspots.length > 0 && (
          <div className="absolute top-3.5 right-3.5 z-10 px-2.5 py-1 rounded-lg bg-slate-950/70 backdrop-blur-md border border-white/15 text-[10px] font-mono text-white/85">
            {hotspots.length} pontos interativos
          </div>
        )
      )}

      {/* Hotspots clicáveis ancorados sobre a fotografia */}
      {hotspots.map((spot) => {
        const isActive = currentHotspotId === spot.id;
        return (
          <button
            key={spot.id}
            type="button"
            onClick={(e) => handleSelectHotspot(e, spot.id)}
            aria-label={`Inspecionar ${spot.label}`}
            aria-pressed={isActive}
            style={{
              left: `${spot.xPercent}%`,
              top: `${spot.yPercent}%`,
            }}
            className="absolute z-20 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
          >
            {!isActive && (
              <span
                aria-hidden="true"
                className="hotspot-pulse-ring absolute inset-1 rounded-full border-2"
                style={{ borderColor: spot.accentColor || "#ffffff" }}
              />
            )}
            <span
              className={`relative w-6 h-6 rounded-full border flex items-center justify-center shadow-lg transition-transform duration-200 ${
                isActive
                  ? "bg-white text-slate-950 border-white scale-110"
                  : "bg-slate-950/85 text-white border-white/60 hover:scale-110"
              }`}
            >
              {isActive ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
            </span>
          </button>
        );
      })}

      {/* Cartão flutuante de inspeção do hotspot selecionado */}
      <AnimatePresence mode="wait">
        {activeHotspot && (
          <motion.div
            key={activeHotspot.id}
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="absolute bottom-3.5 left-3.5 right-3.5 z-20 p-3.5 rounded-xl bg-slate-950/88 backdrop-blur-md border border-white/20 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: activeHotspot.accentColor || "#34d399" }}
                />
                <span className="text-xs font-bold truncate">{activeHotspot.label}</span>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-white/10 text-[10px] font-mono text-emerald-300 shrink-0 tabular-nums-strict">
                {activeHotspot.metric}
              </span>
            </div>
            <p className="text-[11px] text-slate-200 leading-relaxed mt-1.5">
              {activeHotspot.description}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {children}

      {caption && !activeHotspot && (
        <figcaption className="absolute bottom-3 left-3.5 right-3.5 z-10 text-[11px] text-white/90 font-medium drop-shadow-sm">
          {caption}
        </figcaption>
      )}
    </figure>
  );
};