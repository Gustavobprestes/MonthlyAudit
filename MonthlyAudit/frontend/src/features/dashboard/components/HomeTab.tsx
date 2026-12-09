import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { DashboardTabKey } from "../../../types/audit";
import { HomeProductShowcase } from "./home/HomeProductShowcase";
import { ServerCorridorTour } from "./home/ServerCorridorTour";

gsap.registerPlugin(ScrollTrigger);

interface HomeTabProps {
  userName: string;
  clientsCount: number;
  historyCount: number;
  templatesCount: number;
  isAdmin: boolean;
  onNavigate: (target: DashboardTabKey) => void;
}

export function HomeTab({
  userName,
  clientsCount,
  historyCount,
  templatesCount,
  isAdmin,
  onNavigate,
}: HomeTabProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = wrapperRef.current;
    if (!root) return;

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const sections = root.querySelectorAll<HTMLElement>(".home-reveal");
      sections.forEach((sec) => {
        gsap.from(sec, {
          opacity: 0,
          y: 28,
          duration: 0.7,
          ease: "power3.out",
          clearProps: "transform",
          scrollTrigger: {
            trigger: sec,
            start: "top 86%",
            once: true,
          },
        });
      });

      const photos = root.querySelectorAll<HTMLElement>("[data-photo-parallax]");
      photos.forEach((img) => {
        gsap.fromTo(
          img,
          { yPercent: -5 },
          {
            yPercent: 5,
            ease: "none",
            scrollTrigger: {
              trigger: img.parentElement,
              start: "top bottom",
              end: "bottom top",
              scrub: 0.6,
            },
          }
        );
      });

      ScrollTrigger.refresh();
    });

    return () => {
      mm.revert();
    };
  }, []);

  const handleNavigateSafe = (target: DashboardTabKey) => {
    if (
      !isAdmin &&
      (target === "ecosystems" || target === "accounts" || target === "pdf-studio")
    ) {
      onNavigate("audit");
      return;
    }
    onNavigate(target);
  };

  return (
    <div ref={wrapperRef} className="space-y-14 w-full pb-4">
      {/* 1. HERO + TOUR DO SERVIDOR EM CANVAS OTIMIZADO NO SCROLL */}
      <ServerCorridorTour
        userName={userName}
        clientsCount={clientsCount}
        historyCount={historyCount}
        templatesCount={templatesCount}
        isAdmin={isAdmin}
        onNavigate={handleNavigateSafe}
      />

      {/* 2. CAPÍTULOS INTERATIVOS DE PRODUTO */}
      <HomeProductShowcase isAdmin={isAdmin} onNavigate={handleNavigateSafe} />
    </div>
  );
}