import { useEffect, type RefObject } from "react";

interface ParallaxOptions {
  /** Intensidade máxima de deslocamento em pixels (padrão: 10) */
  strength?: number;
  /** Inverte a direção do movimento */
  inverted?: boolean;
}

export function useMouseParallax(
  ref: RefObject<HTMLElement | null>,
  { strength = 10, inverted = false }: ParallaxOptions = {}
) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarsePointer = window.matchMedia("(pointer: coarse)").matches;
    if (reducedMotion || coarsePointer) return;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId = 0;
    const dir = inverted ? -1 : 1;

    const onMove = (e: MouseEvent) => {
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      targetX = nx * strength * dir;
      targetY = ny * strength * dir;
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.08;
      currentY += (targetY - currentY) * 0.08;
      el.style.transform = `translate3d(${currentX.toFixed(2)}px, ${currentY.toFixed(2)}px, 0)`;
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("mousemove", onMove);
      window.cancelAnimationFrame(rafId);
      el.style.transform = "";
    };
  }, [ref, strength, inverted]);
}