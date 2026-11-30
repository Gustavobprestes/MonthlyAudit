// frontend/src/hooks/useSmoothScroll.ts
import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

export function useSmoothScroll(enabled = true) {
  useEffect(() => {
    if (!enabled) return;

    const mm = gsap.matchMedia();

    mm.add(
      {
        isDesktop: "(min-width: 1024px)",
        reduceMotion: "(prefers-reduced-motion: reduce)",
      },
      (context) => {
        const isDesktop = context.conditions?.isDesktop ?? false;
        const reduceMotion = context.conditions?.reduceMotion ?? false;

        if (reduceMotion || !isDesktop || ScrollTrigger.isTouch) {
          return;
        }

        const lenis = new Lenis({
          autoRaf: false,
          duration: 1.05,
          easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        });

        lenis.on("scroll", ScrollTrigger.update);

        const tick = (time: number) => {
          lenis.raf(time * 1000);
        };

        gsap.ticker.add(tick);
        gsap.ticker.lagSmoothing(0);

        return () => {
          gsap.ticker.remove(tick);
          lenis.destroy();
        };
      }
    );

    return () => {
      mm.revert();
    };
  }, [enabled]);
}