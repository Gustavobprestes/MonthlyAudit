import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import {
  loadFxPreferences,
  subscribeFxPreferences,
  type FxPreferences,
} from "../lib/fxPrefs";

interface GlobalMotionFxProps {
  interactive?: boolean;
  prefs?: FxPreferences;
}

const TILT_MAX_DEG = 3.0;
const TILT_MAX_PX = 3.5;

export function GlobalMotionFx({ interactive = true, prefs: externalPrefs }: GlobalMotionFxProps) {
  const [internalPrefs, setInternalPrefs] = useState<FxPreferences>(() => loadFxPreferences());
  const [showBackTop, setShowBackTop] = useState(false);
  const [finePointer, setFinePointer] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const prefs = externalPrefs ?? internalPrefs;

  const spotlightRef = useRef<HTMLDivElement>(null);
  const cursorDotRef = useRef<HTMLDivElement>(null);
  const cursorRingRef = useRef<HTMLDivElement>(null);
  const activeTiltElRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (externalPrefs) return;
    return subscribeFxPreferences(setInternalPrefs);
  }, [externalPrefs]);

  useEffect(() => {
    document.documentElement.classList.toggle("softlan-density-compact", prefs.compactDensity);
    return () => {
      document.documentElement.classList.remove("softlan-density-compact");
    };
  }, [prefs.compactDensity]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqFine = window.matchMedia("(hover: hover) and (pointer: fine)");

    const sync = () => {
      setReducedMotion(mqReduced.matches);
      setFinePointer(mqFine.matches);
    };
    sync();
    mqReduced.addEventListener("change", sync);
    mqFine.addEventListener("change", sync);
    return () => {
      mqReduced.removeEventListener("change", sync);
      mqFine.removeEventListener("change", sync);
    };
  }, []);

  // Visibilidade do botão Voltar ao Topo
  useEffect(() => {
    const onScroll = () => {
      setShowBackTop((window.scrollY || 0) > 320);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const allowCursor = interactive && prefs.customCursor && finePointer && !reducedMotion;
  const allowSpotlight = interactive && prefs.cursorSpotlight && finePointer && !reducedMotion;
  const allowTilt = interactive && prefs.tiltCards && finePointer && !reducedMotion;

  // Cursor customizado + Glow/Spotlight + Tilt Card
  useEffect(() => {
    const anyPointerFx = allowCursor || allowSpotlight || allowTilt;
    if (!anyPointerFx) {
      document.documentElement.classList.remove("fx-custom-cursor-active");
      if (activeTiltElRef.current) {
        activeTiltElRef.current.style.transform = "";
        activeTiltElRef.current = null;
      }
      return;
    }

    document.documentElement.classList.toggle("fx-custom-cursor-active", allowCursor);

    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.5;
    let currentX = targetX;
    let currentY = targetY;
    let ringX = targetX;
    let ringY = targetY;
    let visible = false;
    let isInteractiveTarget = false;
    let rafId = 0;

    const resetTilt = (el: HTMLElement | null) => {
      if (!el) return;
      el.style.transform = "";
    };

    const onPointerMove = (e: PointerEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      visible = true;

      const rawTarget = e.target as HTMLElement | null;
      if (allowCursor) {
        isInteractiveTarget = Boolean(
          rawTarget?.closest(
            "a, button, [role='button'], [role='tab'], [role='switch'], input, select, textarea"
          )
        );
      }

      if (allowTilt) {
        const card =
          (rawTarget?.closest("[data-tilt-card], .squircle-card") as HTMLElement | null) || null;
        if (card && card.offsetHeight <= 620 && card.offsetWidth <= 740) {
          if (activeTiltElRef.current && activeTiltElRef.current !== card) {
            resetTilt(activeTiltElRef.current);
          }
          const rect = card.getBoundingClientRect();
          const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
          const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
          card.style.transform = `perspective(1000px) rotateX(${(-ny * TILT_MAX_DEG).toFixed(2)}deg) rotateY(${(nx * TILT_MAX_DEG).toFixed(2)}deg) translate3d(${(nx * TILT_MAX_PX).toFixed(1)}px, ${(ny * TILT_MAX_PX).toFixed(1)}px, 0)`;
          activeTiltElRef.current = card;
        } else if (activeTiltElRef.current) {
          resetTilt(activeTiltElRef.current);
          activeTiltElRef.current = null;
        }
      }
    };

    const onLeave = () => {
      visible = false;
      isInteractiveTarget = false;
      if (activeTiltElRef.current) {
        resetTilt(activeTiltElRef.current);
        activeTiltElRef.current = null;
      }
    };

    const renderFx = () => {
      rafId = window.requestAnimationFrame(renderFx);

      currentX += (targetX - currentX) * 0.22;
      currentY += (targetY - currentY) * 0.22;
      ringX += (targetX - ringX) * 0.14;
      ringY += (targetY - ringY) * 0.14;

      if (allowSpotlight && spotlightRef.current) {
        spotlightRef.current.style.opacity = visible ? "1" : "0";
        spotlightRef.current.style.background = `radial-gradient(520px circle at ${currentX.toFixed(0)}px ${currentY.toFixed(0)}px, color-mix(in oklch, var(--accent) 13%, transparent), transparent 68%)`;
      }

      if (allowCursor && cursorDotRef.current && cursorRingRef.current) {
        const alpha = visible ? "1" : "0";
        cursorDotRef.current.style.opacity = alpha;
        cursorDotRef.current.style.transform = `translate3d(${targetX.toFixed(1)}px, ${targetY.toFixed(1)}px, 0) translate(-50%, -50%) scale(${isInteractiveTarget ? 0.65 : 1})`;

        cursorRingRef.current.style.opacity = alpha;
        cursorRingRef.current.style.transform = `translate3d(${ringX.toFixed(1)}px, ${ringY.toFixed(1)}px, 0) translate(-50%, -50%) scale(${isInteractiveTarget ? 1.38 : 1})`;
      }
    };

    rafId = window.requestAnimationFrame(renderFx);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);

    return () => {
      window.cancelAnimationFrame(rafId);
      document.documentElement.classList.remove("fx-custom-cursor-active");
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", onLeave);
      if (activeTiltElRef.current) {
        resetTilt(activeTiltElRef.current);
        activeTiltElRef.current = null;
      }
    };
  }, [allowCursor, allowSpotlight, allowTilt]);

  const handleBackToTop = () => {
    const win = window as Window & {
      __softlanLenis?: { scrollTo: (target: number) => void };
    };
    if (win.__softlanLenis) {
      win.__softlanLenis.scrollTo(0);
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <>
      <style>{`
        html.softlan-density-compact {
          font-size: 13.5px;
        }

        @media (hover: hover) and (pointer: fine) {
          html.fx-custom-cursor-active,
          html.fx-custom-cursor-active body,
          html.fx-custom-cursor-active a,
          html.fx-custom-cursor-active button,
          html.fx-custom-cursor-active [role="button"],
          html.fx-custom-cursor-active [role="tab"],
          html.fx-custom-cursor-active [role="switch"] {
            cursor: none !important;
          }
        }

        .fx-cursor-spotlight {
          position: fixed;
          inset: 0;
          z-index: 2;
          pointer-events: none;
          opacity: 0;
          transition: opacity 0.3s ease;
        }

        .fx-cursor-dot {
          position: fixed;
          top: 0;
          left: 0;
          width: 7px;
          height: 7px;
          border-radius: 9999px;
          background: var(--accent, #ff5a1f);
          pointer-events: none;
          z-index: 9999;
          opacity: 0;
          will-change: transform, opacity;
          transition: opacity 0.2s ease, transform 0.12s ease-out;
          box-shadow: 0 0 10px color-mix(in oklch, var(--accent, #ff5a1f) 70%, transparent);
        }

        .fx-cursor-ring {
          position: fixed;
          top: 0;
          left: 0;
          width: 30px;
          height: 30px;
          border-radius: 9999px;
          border: 1.5px solid color-mix(in oklch, var(--accent, #ff5a1f) 65%, transparent);
          background: color-mix(in oklch, var(--accent, #ff5a1f) 6%, transparent);
          pointer-events: none;
          z-index: 9998;
          opacity: 0;
          will-change: transform, opacity;
          transition: opacity 0.2s ease, transform 0.16s cubic-bezier(0.22, 1, 0.36, 1);
        }

        [data-tilt-card],
        .squircle-card {
          transform-style: preserve-3d;
          transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.25s ease, box-shadow 0.25s ease;
        }

        .fx-back-to-top {
          position: fixed;
          right: 20px;
          bottom: 20px;
          z-index: 60;
          width: 42px;
          height: 42px;
          border-radius: 9999px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: var(--bg-elevated, #141a26);
          color: var(--text-primary, #f8fafc);
          border: 1px solid color-mix(in oklch, var(--accent, #ff5a1f) 45%, var(--border-subtle, rgba(255,255,255,0.2)));
          box-shadow: 0 12px 30px -8px rgba(0, 0, 0, 0.55);
          cursor: pointer;
          transition: opacity 0.25s ease, transform 0.25s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.2s ease;
        }

        .fx-back-to-top:hover {
          background: var(--accent, #ff5a1f);
          color: #ffffff;
          transform: translateY(-3px);
        }
      `}</style>

      {allowSpotlight && (
        <div ref={spotlightRef} className="fx-cursor-spotlight" aria-hidden="true" />
      )}

      {allowCursor && (
        <>
          <div ref={cursorRingRef} className="fx-cursor-ring" aria-hidden="true" />
          <div ref={cursorDotRef} className="fx-cursor-dot" aria-hidden="true" />
        </>
      )}

      <button
        type="button"
        onClick={handleBackToTop}
        aria-label="Voltar ao topo"
        title="Voltar ao topo"
        className={`fx-back-to-top ${
          showBackTop
            ? "opacity-100 translate-y-0 pointer-events-auto"
            : "opacity-0 translate-y-4 pointer-events-none"
        }`}
      >
        <ArrowUp className="w-4 h-4" />
      </button>
    </>
  );
}