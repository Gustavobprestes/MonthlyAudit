import { useCallback, useEffect, useRef, useState } from "react";

interface InteractiveBackgroundSwitchProps {
  enabled: boolean;
  onChange: (nextEnabled: boolean) => void;
}

const TRACK_WIDTH = 72;
const THUMB_SIZE = 26;
const TRACK_PADDING = 3;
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
      if (Math.abs(deltaX) > 3) {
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

  const waveScaleY = 0.16 + progress * 0.84;
  const waveShiftPx = (progress - 0.5) * 14;
  const glowLeftPercent = 18 + progress * 64;

  return (
    <div
      className="px-2.5 pt-2.5 pb-1.5 border-t select-none"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <style>{`
        @keyframes softlanSwitchRibbonFlow {
          0% { transform: translate3d(0px, 0px, 0); }
          100% { transform: translate3d(-36px, 0px, 0); }
        }
        @media (prefers-reduced-motion: reduce) {
          .softlan-switch-ribbon-anim {
            animation: none !important;
          }
        }
      `}</style>

      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold theme-text-primary leading-tight">
            Fundo interativo
          </div>
          <div className="text-[10px] theme-text-muted truncate mt-0.5">
            {progress >= 0.5 ? "Ondas ativas · arraste" : "Fundo estático · arraste"}
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Ativar ou desativar o fundo interativo"
          title="Arraste para os lados ou clique para alternar o fundo interativo"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishInteraction}
          onPointerCancel={finishInteraction}
          onKeyDown={handleKeyDown}
          style={{
            width: `${TRACK_WIDTH}px`,
            height: `${THUMB_SIZE + TRACK_PADDING * 2}px`,
            touchAction: "none",
            backgroundColor:
              progress > 0.05
                ? `color-mix(in oklch, var(--accent) ${Math.round(14 + progress * 24)}%, var(--bg-surface))`
                : "var(--bg-hover)",
            borderColor:
              progress > 0.45
                ? "color-mix(in oklch, var(--accent) 58%, var(--border-subtle))"
                : "var(--border-subtle)",
          }}
          className={`relative shrink-0 rounded-full border overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
            dragging ? "cursor-grabbing" : "cursor-grab"
          } transition-colors duration-200`}
        >
          {/* Brilho radial que acompanha o arraste, remetendo ao foco do cursor no shader */}
          <span
            aria-hidden="true"
            style={{
              left: `${glowLeftPercent}%`,
              opacity: 0.12 + progress * 0.55,
              background:
                "radial-gradient(circle, var(--accent) 0%, transparent 72%)",
              transform: "translate(-50%, -50%)",
            }}
            className="pointer-events-none absolute top-1/2 w-12 h-12 rounded-full blur-[6px]"
          />

          {/* Fitas topográficas SVG inspiradas nas isolinhas do fundo interativo */}
          <span
            aria-hidden="true"
            style={{
              opacity: 0.25 + progress * 0.7,
              transform: `translate3d(${waveShiftPx.toFixed(1)}px, 0, 0) scaleY(${waveScaleY.toFixed(3)})`,
              transition: dragging ? "none" : "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease",
            }}
            className="pointer-events-none absolute inset-0 flex items-center"
          >
            <svg
              viewBox="0 0 144 32"
              fill="none"
              preserveAspectRatio="none"
              style={{
                width: "200%",
                height: "100%",
                animation:
                  progress > 0.25
                    ? "softlanSwitchRibbonFlow 3.4s linear infinite"
                    : "none",
              }}
              className="softlan-switch-ribbon-anim shrink-0"
            >
              <path
                d="M0 17 C 12 7, 24 27, 36 17 C 48 7, 60 27, 72 17 C 84 7, 96 27, 108 17 C 120 7, 132 27, 144 17"
                stroke="var(--accent)"
                strokeWidth="1.35"
                strokeOpacity="0.85"
              />
              <path
                d="M0 21 C 12 12, 24 29, 36 21 C 48 12, 60 29, 72 21 C 84 12, 96 29, 108 21 C 120 12, 132 29, 144 21"
                stroke="var(--text-primary)"
                strokeWidth="0.9"
                strokeOpacity="0.38"
              />
              <path
                d="M0 12 C 12 4, 24 21, 36 12 C 48 4, 60 21, 72 12 C 84 4, 96 21, 108 12 C 120 4, 132 21, 144 12"
                stroke="var(--accent)"
                strokeWidth="0.95"
                strokeOpacity="0.5"
              />
            </svg>
          </span>

          {/* Botão deslizante com núcleo de ondas que reage à posição do arraste */}
          <span
            aria-hidden="true"
            style={{
              width: `${THUMB_SIZE}px`,
              height: `${THUMB_SIZE}px`,
              top: `${TRACK_PADDING - 1}px`,
              left: `${TRACK_PADDING}px`,
              transform: `translate3d(${thumbX.toFixed(2)}px, 0, 0) scale(${dragging ? 1.06 : 1})`,
              transition: dragging
                ? "none"
                : "transform 260ms cubic-bezier(0.22, 1, 0.36, 1), background-color 220ms ease, box-shadow 220ms ease",
              backgroundColor:
                progress >= 0.5
                  ? "var(--accent)"
                  : "var(--bg-surface-strong)",
              borderColor:
                progress >= 0.5
                  ? "color-mix(in oklch, white 32%, var(--accent))"
                  : "var(--border-strong)",
              boxShadow:
                progress >= 0.5
                  ? "0 2px 10px color-mix(in oklch, var(--accent) 52%, transparent)"
                  : "0 1px 4px rgba(0, 0, 0, 0.25)",
            }}
            className="pointer-events-none absolute rounded-full border flex items-center justify-center"
          >
            <svg
              viewBox="0 0 18 18"
              fill="none"
              style={{
                transform: `rotate(${(progress * 24 - 12).toFixed(1)}deg)`,
                transition: dragging ? "none" : "transform 260ms ease",
                color: progress >= 0.5 ? "#ffffff" : "var(--text-muted)",
              }}
              className="w-3.5 h-3.5"
            >
              <path
                d={
                  progress > 0.25
                    ? "M2 6.5 C 5 3.8, 7.5 9.2, 10.5 6.5 C 12.8 4.4, 14.5 7.6, 16 6.5"
                    : "M2.5 6.5 L 15.5 6.5"
                }
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d={
                  progress > 0.25
                    ? "M2 11.5 C 5 8.8, 7.5 14.2, 10.5 11.5 C 12.8 9.4, 14.5 12.6, 16 11.5"
                    : "M4 11.5 L 14 11.5"
                }
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeOpacity={0.45 + progress * 0.55}
              />
            </svg>
          </span>
        </button>
      </div>
    </div>
  );
}