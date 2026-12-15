import { useEffect, useState } from "react";
import Lenis from "lenis";
import {
  loadFxPreferences,
  subscribeFxPreferences,
  type FxPreferences,
} from "../lib/fxPrefs";

function isInsideScrollableContainer(node: Element | null): boolean {
  let el: Element | null = node;
  while (el && el !== document.body && el !== document.documentElement) {
    if (
      el.hasAttribute("data-lenis-prevent") ||
      el.hasAttribute("data-lenis-prevent-wheel") ||
      el.getAttribute("aria-modal") === "true" ||
      el.getAttribute("role") === "dialog" ||
      el.getAttribute("role") === "listbox" ||
      el.getAttribute("role") === "menu"
    ) {
      return true;
    }

    const style = window.getComputedStyle(el);
    const overflowY = style.overflowY;
    if (
      (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") &&
      el.scrollHeight > el.clientHeight + 1
    ) {
      return true;
    }

    el = el.parentElement;
  }
  return false;
}

export function useSmoothScroll(enabled = true) {
  const [prefs, setPrefs] = useState<FxPreferences>(() => loadFxPreferences());

  useEffect(() => {
    return subscribeFxPreferences(setPrefs);
  }, []);

  useEffect(() => {
    if (!enabled || !prefs.smoothScroll) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const lenis = new Lenis({
      lerp: 0.085,
      wheelMultiplier: 1,
      smoothWheel: true,
      prevent: (node) => isInsideScrollableContainer(node),
    });

    const win = window as Window & { __softlanLenis?: Lenis };
    win.__softlanLenis = lenis;

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    };
    rafId = window.requestAnimationFrame(raf);

    return () => {
      window.cancelAnimationFrame(rafId);
      lenis.destroy();
      if (win.__softlanLenis === lenis) {
        delete win.__softlanLenis;
      }
    };
  }, [enabled, prefs.smoothScroll]);
}