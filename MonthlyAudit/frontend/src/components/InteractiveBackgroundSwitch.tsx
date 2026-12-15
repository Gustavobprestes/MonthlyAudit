import { useCallback, useEffect, useRef, useState } from "react";

interface InteractiveBackgroundSwitchProps {
  enabled: boolean;
  onChange: (nextEnabled: boolean) => void;
}

const TRACK_WIDTH = 38;
const THUMB_SIZE = 16;
const TRACK_PADDING = 2;
const TRACK_HEIGHT = THUMB_SIZE + TRACK_PADDING * 2;
const MAX_TRAVEL = TRACK_WIDTH - THUMB_SIZE - TRACK_PADDING * 2;

export function InteractiveBackgroundSwitch({
  enabled,
  onChange,
}: InteractiveBackgroundSwitchProps) {
  const [dragging, setDragging] = useState(false);
  const [dragProgress, setDragProgress] = useState<number>(enabled ? 1 : 0);

  const startXRef = useRef(0);
  const startProgressRef = useRef(enabled ? 1 : 0);
  const movedRef = useRef(false);
  const latestProgressRef = useRef(enabled ? 1 : 0);

  useEffect(() => {
    if (!dragging) {
      const next = enabled ? 1 : 0;
      setDragProgress(next);
      latestProgressRef.current = next;
    }
  }, [enabled, dragging]);

  const progress = dragging ? dragProgress : enabled ? 1 : 0;
  const thumbX = progress * MAX_TRAVEL;

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      startXRef.current = event.clientX;
      const initial = enabled ? 1 : 0;
      startProgressRef.current = initial;
      latestProgressRef.current = initial;
      movedRef.current = false;
      setDragProgress(initial);
      setDragging(true);
    },
    [enabled]
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      if (!dragging) return;
      const deltaX = event.clientX - startXRef.current;
      if (Math.abs(deltaX) > 2) {
        movedRef.current = true;
      }
      const next = Math.min(1, Math.max(0, startProgressRef.current + deltaX / MAX_TRAVEL));
      latestProgressRef.current = next;
      setDragProgress(next);
    },
    [dragging]
  );

  const finishInteraction = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      if (!dragging) return;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      setDragging(false);

      if (!movedRef.current) {
        onChange(!enabled);
        return;
      }

      const shouldEnable = latestProgressRef.current >= 0.5;
      setDragProgress(shouldEnable ? 1 : 0);
      if (shouldEnable !== enabled) {
        onChange(shouldEnable);
      }
    },
    [dragging, enabled, onChange]
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        if (!enabled) onChange(true);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        if (enabled) onChange(false);
      } else if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        onChange(!enabled);
      }
    },
    [enabled, onChange]
  );

  const waveScaleY = 0.25 + progress * 0.75;
  const waveShiftPx = (progress - 0.5) * 6;
  const glowLeftPercent = 24 + progress * 52;

  return (
    <div
      className="px-2.5 pt-2 pb-1.5 border-t select-none"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <style>{`
        @keyframes softlanSwitchRibbonFlow {
          0% { transform: translate3d(0px, 0px, 0); }
          100% { transform: translate3d(-19px, 0px, 0); }
        }
        @media (prefers-reduced-motion: reduce) {
          .softlan-switch-ribbon-anim {
            animation: none !important;
          }
        }
      `}</style>

      <div className="flex items-center justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold theme-text-primary leading-tight truncate">
            Fundo interativo
          </div>
          <div className="text-[10px] theme-text-muted truncate mt-0.5">
            {progress >= 0.5 ? "Ondas ativas" : "Modo estático"}
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Ativar ou desativar o fundo interativo"
          title="Clique ou arraste para alternar o fundo interativo"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishInteraction}
          onPointerCancel={finishInteraction}
          onKeyDown={handleKeyDown}
          style={{
            width: `${TRACK_WIDTH}px`,
            height: `${TRACK_HEIGHT}px`,
            touchAction: "none",
            backgroundColor:
              progress > 0.05
                ? `color-mix(in oklch, var(--accent) ${Math.round(18 + progress * 26)}%, var(--bg-surface))`
                : "var(--bg-hover)",
            borderColor:
              progress > 0.45
                ? "color-mix(in oklch, var(--accent) 55%, var(--border-subtle))"
                : "var(--border-subtle)",
          }}
          className={`relative shrink-0 rounded-full border overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
            dragging ? "cursor-grabbing" : "cursor-pointer"
          } transition-colors duration-200`}
        >
          <span
            aria-hidden="true"
            style={{
              left: `${glowLeftPercent}%`,
              opacity: 0.1 + progress * 0.48,
              background:
                "radial-gradient(circle, var(--accent) 0%, transparent 72%)",
              transform: "translate(-50%, -50%)",
            }}
            className="pointer-events-none absolute top-1/2 w-6 h-6 rounded-full blur-[3px]"
          />

          <span
            aria-hidden="true"
            style={{
              opacity: 0.22 + progress * 0.68,
              transform: `translate3d(${waveShiftPx.toFixed(1)}px, 0, 0) scaleY(${waveScaleY.toFixed(3)})`,
              transition: dragging
                ? "none"
                : "transform 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease",
            }}
            className="pointer-events-none absolute inset-0 flex items-center"
          >
            <svg
              viewBox="0 0 76 20"
              fill="none"
              preserveAspectRatio="none"
              style={{
                width: "200%",
                height: "100%",
                animation:
                  progress > 0.25
                    ? "softlanSwitchRibbonFlow 3.2s linear infinite"
                    : "none",
              }}
              className="softlan-switch-ribbon-anim shrink-0"
            >
              <path
                d="M0 10 C 6.3 4.5, 12.7 15.5, 19 10 C 25.3 4.5, 31.7 15.5, 38 10 C 44.3 4.5, 50.7 15.5, 57 10 C 63.3 4.5, 69.7 15.5, 76 10"
                stroke="var(--accent)"
                strokeWidth="1.2"
                strokeOpacity="0.85"
              />
              <path
                d="M0 13.5 C 6.3 8.5, 12.7 17.5, 19 13.5 C 25.3 8.5, 31.7 17.5, 38 13.5 C 44.3 8.5, 50.7 17.5, 57 13.5 C 63.3 8.5, 69.7 17.5, 76 13.5"
                stroke="var(--text-primary)"
                strokeWidth="0.8"
                strokeOpacity="0.35"
              />
            </svg>
          </span>

          <span
            aria-hidden="true"
            style={{
              width: `${THUMB_SIZE}px`,
              height: `${THUMB_SIZE}px`,
              top: `${TRACK_PADDING - 1}px`,
              left: `${TRACK_PADDING - 1}px`,
              transform: `translate3d(${thumbX.toFixed(2)}px, 0, 0) scale(${dragging ? 1.05 : 1})`,
              transition: dragging
                ? "none"
                : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1), background-color 200ms ease, box-shadow 200ms ease",
              backgroundColor:
                progress >= 0.5
                  ? "var(--accent)"
                  : "var(--bg-surface-strong)",
              borderColor:
                progress >= 0.5
                  ? "color-mix(in oklch, white 30%, var(--accent))"
                  : "var(--border-strong)",
              boxShadow:
                progress >= 0.5
                  ? "0 1px 6px color-mix(in oklch, var(--accent) 48%, transparent)"
                  : "0 1px 2px rgba(0, 0, 0, 0.22)",
            }}
            className="pointer-events-none absolute rounded-full border flex items-center justify-center"
          >
            <span
              style={{
                backgroundColor: progress >= 0.5 ? "#ffffff" : "var(--text-muted)",
                opacity: progress >= 0.5 ? 0.9 : 0.45,
                transform: `scale(${0.75 + progress * 0.25})`,
                transition: dragging ? "none" : "transform 200ms ease, opacity 200ms ease",
              }}
              className="w-1.5 h-1.5 rounded-full"
            />
          </span>
        </button>
      </div>
    </div>
  );
}