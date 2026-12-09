import React, { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowRight,
  CalendarClock,
  FileText,
  History,
  Pause,
  Play,
} from "lucide-react";
import { WhatsAppIcon } from "../../../../components/SoftlanSystemIcons";
import type { DashboardTabKey } from "../../../../types/audit";

gsap.registerPlugin(ScrollTrigger);

interface ServerCorridorTourProps {
  userName: string;
  clientsCount: number;
  historyCount: number;
  templatesCount: number;
  isAdmin: boolean;
  onNavigate: (target: DashboardTabKey) => void;
}

interface ScrollChapter {
  id: string;
  stepNumber: string;
  shortLabel: string;
  title: string;
  caption: string;
  targetTab: DashboardTabKey;
  ctaLabel: string;
  progressStart: number;
  progressCenter: number;
}

const FRAME_SEQUENCE_DIR = "/assets/home/server-frames";
const TOTAL_SEQUENCE_FRAMES = 64;
const ANCHOR_FRAME_STEP = 8;
const MAX_CANVAS_DPR = 1.5;

const SERVER_TOUR_VIDEO_SRC = "/assets/home/server-corridor-tour.mp4";
const SERVER_TOUR_POSTER_SRC = "/assets/home/hero-datacenter.jpg";

const FRAME_EASE_FACTOR = 0.22;
const FRAME_EPSILON = 0.02;
const VIDEO_SEEK_EPSILON_SEC = 0.02;
const VIDEO_EASE_FACTOR = 0.18;
const VIDEO_MAX_FRAME_STEP_SEC = 0.1;
const AUTO_SCROLL_SPEED_PX_PER_FRAME = 3.0;

const SCROLL_CHAPTERS: ScrollChapter[] = [
  {
    id: "hero",
    stepNumber: "01",
    shortLabel: "Início",
    title: "Relatórios mensais de TI prontos em PDF.",
    caption:
      "Reúna dados do GLPI, Bitdefender, Zabbix e Backblaze B2 em um PDF assinado com SHA-256 e envie por Gmail ou WhatsApp.",
    targetTab: "audit",
    ctaLabel: "Abrir Estúdio",
    progressStart: 0,
    progressCenter: 0,
  },
  {
    id: "glpi",
    stepNumber: "02",
    shortLabel: "GLPI",
    title: "Chamados, inventário e CNJ em um só lugar",
    caption:
      "Puxa automaticamente chamados, Plantão do Óbito, lista de máquinas e dados do titular direto do GLPI.",
    targetTab: "ecosystems",
    ctaLabel: "Ver Clientes",
    progressStart: 0.18,
    progressCenter: 0.28,
  },
  {
    id: "bitdefender",
    stepNumber: "03",
    shortLabel: "Bitdefender",
    title: "Proteção de cada máquina sempre em dia",
    caption:
      "Mostra licenças usadas, validade e o status do Bitdefender em cada computador e servidor do cliente.",
    targetTab: "audit",
    ctaLabel: "Ver no Estúdio",
    progressStart: 0.4,
    progressCenter: 0.5,
  },
  {
    id: "backups",
    stepNumber: "04",
    shortLabel: "Backups",
    title: "Backups acompanhados dia a dia",
    caption:
      "Veja no calendário se as cópias locais e na nuvem Backblaze B2 rodaram bem e acompanhe o uso de disco.",
    targetTab: "audit",
    ctaLabel: "Conferir Backups",
    progressStart: 0.62,
    progressCenter: 0.72,
  },
  {
    id: "delivery",
    stepNumber: "05",
    shortLabel: "Envio",
    title: "Entrega rápida por Gmail e WhatsApp",
    caption:
      "Envie o PDF por Gmail com sua assinatura ou direto no WhatsApp, sem abrir chamado na fila do Digisac.",
    targetTab: "whatsapp",
    ctaLabel: "Abrir WhatsApp",
    progressStart: 0.82,
    progressCenter: 0.96,
  },
];

function formatFrameUrl(indexZeroBased: number): string {
  const num = String(indexZeroBased + 1).padStart(3, "0");
  return `${FRAME_SEQUENCE_DIR}/frame-${num}.webp`;
}

function resolveChapterIndex(progress: number): number {
  for (let i = SCROLL_CHAPTERS.length - 1; i >= 0; i--) {
    if (progress >= SCROLL_CHAPTERS[i].progressStart) {
      return i;
    }
  }
  return 0;
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  canvasWidth: number,
  canvasHeight: number
) {
  if (!img.naturalWidth || !img.naturalHeight || !canvasWidth || !canvasHeight) return;

  const imgRatio = img.naturalWidth / img.naturalHeight;
  const canvasRatio = canvasWidth / canvasHeight;

  let drawWidth = canvasWidth;
  let drawHeight = canvasHeight;
  let offsetX = 0;
  let offsetY = 0;

  if (imgRatio > canvasRatio) {
    drawWidth = canvasHeight * imgRatio;
    offsetX = (canvasWidth - drawWidth) * 0.5;
  } else {
    drawHeight = canvasWidth / imgRatio;
    offsetY = (canvasHeight - drawHeight) * 0.5;
  }

  ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
}

function findNearestLoadedImage(
  frames: (HTMLImageElement | null)[],
  targetIndex: number
): HTMLImageElement | null {
  const clamped = Math.max(0, Math.min(frames.length - 1, targetIndex));
  if (frames[clamped]) return frames[clamped];

  for (let offset = 1; offset < frames.length; offset++) {
    const prev = clamped - offset;
    if (prev >= 0 && frames[prev]) return frames[prev];
    const next = clamped + offset;
    if (next < frames.length && frames[next]) return frames[next];
  }
  return null;
}

export const ServerCorridorTour: React.FC<ServerCorridorTourProps> = ({
  userName,
  clientsCount,
  historyCount,
  templatesCount,
  isAdmin,
  onNavigate,
}) => {
  const trackRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const fallbackImgRef = useRef<HTMLImageElement>(null);

  const framesRef = useRef<(HTMLImageElement | null)[]>(
    Array.from({ length: TOTAL_SEQUENCE_FRAMES }, () => null)
  );
  const currentFrameRef = useRef<number>(0);
  const targetFrameRef = useRef<number>(0);
  const lastDrawnIndexRef = useRef<number>(-1);

  const durationRef = useRef<number>(0);
  const targetTimeRef = useRef<number>(0);
  const activeIdxRef = useRef<number>(0);
  const isVisibleRef = useRef<boolean>(true);
  const autoScrollRef = useRef<boolean>(false);

  const [activeIndex, setActiveIndex] = useState(0);
  const [sequenceMode, setSequenceMode] = useState<"checking" | "canvas" | "video">("checking");
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [isAutoScrolling, setIsAutoScrolling] = useState(false);

  const firstName = (userName || "Olá").trim().split(/\s+/)[0];
  const currentChapter = SCROLL_CHAPTERS[activeIndex];
  const isHeroChapter = activeIndex === 0;

  const handleNavigateSafe = useCallback(
    (target: DashboardTabKey) => {
      if (
        !isAdmin &&
        (target === "ecosystems" || target === "accounts" || target === "pdf-studio")
      ) {
        onNavigate("audit");
        return;
      }
      onNavigate(target);
    },
    [isAdmin, onNavigate]
  );

  const paintCanvasFrame = useCallback((frameIndex: number, force = false) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rounded = Math.max(0, Math.min(TOTAL_SEQUENCE_FRAMES - 1, Math.round(frameIndex)));
    if (!force && rounded === lastDrawnIndexRef.current) return;

    const img = findNearestLoadedImage(framesRef.current, rounded);
    if (!img) return;

    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    drawImageCover(ctx, img, canvas.width, canvas.height);
    lastDrawnIndexRef.current = rounded;
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadedFlags = new Array<boolean>(TOTAL_SEQUENCE_FRAMES).fill(false);

    const loadSingleFrame = (idx: number): Promise<boolean> =>
      new Promise((resolve) => {
        if (cancelled || loadedFlags[idx]) {
          resolve(true);
          return;
        }
        const img = new Image();
        img.decoding = "async";
        img.onload = () => {
          if (cancelled) {
            resolve(false);
            return;
          }
          loadedFlags[idx] = true;
          framesRef.current[idx] = img;
          if (idx === Math.round(currentFrameRef.current)) {
            paintCanvasFrame(idx, true);
          }
          resolve(true);
        };
        img.onerror = () => resolve(false);
        img.src = formatFrameUrl(idx);
      });

    const bootstrapSequence = async () => {
      const firstOk = await loadSingleFrame(0);
      if (cancelled) return;

      if (!firstOk) {
        setSequenceMode("video");
        return;
      }

      setSequenceMode("canvas");
      window.requestAnimationFrame(() => paintCanvasFrame(0, true));

      const anchorIndices: number[] = [];
      for (let i = ANCHOR_FRAME_STEP; i < TOTAL_SEQUENCE_FRAMES; i += ANCHOR_FRAME_STEP) {
        anchorIndices.push(i);
      }
      if (anchorIndices[anchorIndices.length - 1] !== TOTAL_SEQUENCE_FRAMES - 1) {
        anchorIndices.push(TOTAL_SEQUENCE_FRAMES - 1);
      }
      await Promise.all(anchorIndices.map(loadSingleFrame));
      if (cancelled) return;

      const remaining: number[] = [];
      for (let i = 1; i < TOTAL_SEQUENCE_FRAMES - 1; i++) {
        if (!loadedFlags[i]) remaining.push(i);
      }

      const scheduleIdle = (cb: () => void) => {
        const win = window as Window & {
          requestIdleCallback?: (fn: () => void, opts?: { timeout: number }) => number;
        };
        if (typeof win.requestIdleCallback === "function") {
          win.requestIdleCallback(cb, { timeout: 600 });
        } else {
          window.setTimeout(cb, 32);
        }
      };

      const loadNextBatch = (offset: number) => {
        if (cancelled || offset >= remaining.length) return;
        const batch = remaining.slice(offset, offset + 6);
        Promise.all(batch.map(loadSingleFrame)).then(() => {
          if (!cancelled) {
            scheduleIdle(() => loadNextBatch(offset + 6));
          }
        });
      };

      scheduleIdle(() => loadNextBatch(0));
    };

    bootstrapSequence();

    return () => {
      cancelled = true;
    };
  }, [paintCanvasFrame]);

  useEffect(() => {
    if (sequenceMode !== "canvas") return;
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    const syncCanvasSize = () => {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_CANVAS_DPR);
      const nextWidth = Math.round(rect.width * dpr);
      const nextHeight = Math.round(rect.height * dpr);
      if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
        canvas.width = nextWidth;
        canvas.height = nextHeight;
      }
      paintCanvasFrame(currentFrameRef.current, true);
    };

    syncCanvasSize();
    const observer = new ResizeObserver(syncCanvasSize);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [sequenceMode, paintCanvasFrame]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const visibilityObserver = new IntersectionObserver(
      (entries) => {
        isVisibleRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.01 }
    );
    visibilityObserver.observe(track);

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      ScrollTrigger.create({
        trigger: track,
        start: "top top",
        end: "bottom bottom",
        scrub: 0.5,
        onUpdate: (self) => {
          const progress = Math.min(1, Math.max(0, self.progress));

          if (progressBarRef.current) {
            progressBarRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
          }

          targetFrameRef.current = progress * (TOTAL_SEQUENCE_FRAMES - 1);

          if (durationRef.current > 0) {
            targetTimeRef.current = progress * Math.max(0, durationRef.current - 0.04);
          } else if (fallbackImgRef.current && sequenceMode !== "canvas") {
            const zoom = 1 + progress * 0.22;
            fallbackImgRef.current.style.transform = `scale(${zoom.toFixed(3)})`;
          }

          const nextIdx = resolveChapterIndex(progress);
          if (nextIdx !== activeIdxRef.current) {
            activeIdxRef.current = nextIdx;
            setActiveIndex(nextIdx);
          }
        },
      });

      const refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 420);
      return () => window.clearTimeout(refreshTimer);
    });

    return () => {
      visibilityObserver.disconnect();
      mm.revert();
    };
  }, [sequenceMode]);

  useEffect(() => {
    if (sequenceMode !== "canvas") return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let rafId = 0;
    const tickCanvas = () => {
      rafId = window.requestAnimationFrame(tickCanvas);
      if (!isVisibleRef.current) return;

      const diff = targetFrameRef.current - currentFrameRef.current;
      if (Math.abs(diff) <= FRAME_EPSILON) return;

      currentFrameRef.current += diff * FRAME_EASE_FACTOR;
      paintCanvasFrame(currentFrameRef.current);
    };

    rafId = window.requestAnimationFrame(tickCanvas);
    return () => window.cancelAnimationFrame(rafId);
  }, [sequenceMode, paintCanvasFrame]);

  useEffect(() => {
    if (sequenceMode !== "video" || !videoReady) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let rafId = 0;
    const renderLoop = () => {
      rafId = window.requestAnimationFrame(renderLoop);
      if (!isVisibleRef.current) return;

      const video = videoRef.current;
      const duration = durationRef.current;
      if (!video || duration <= 0 || video.seeking) return;

      const diff = targetTimeRef.current - video.currentTime;
      if (Math.abs(diff) <= VIDEO_SEEK_EPSILON_SEC) return;

      const step =
        Math.sign(diff) *
        Math.min(Math.abs(diff) * VIDEO_EASE_FACTOR, VIDEO_MAX_FRAME_STEP_SEC);
      const nextTime = Math.max(0, Math.min(duration - 0.02, video.currentTime + step));
      video.currentTime = nextTime;
    };

    rafId = window.requestAnimationFrame(renderLoop);
    return () => window.cancelAnimationFrame(rafId);
  }, [sequenceMode, videoReady]);

  useEffect(() => {
    autoScrollRef.current = isAutoScrolling;
    if (!isAutoScrolling) return;

    const stopAuto = () => {
      autoScrollRef.current = false;
      setIsAutoScrolling(false);
    };

    window.addEventListener("wheel", stopAuto, { passive: true });
    window.addEventListener("touchstart", stopAuto, { passive: true });

    let rafId = 0;
    const stepScroll = () => {
      if (!autoScrollRef.current) return;
      const track = trackRef.current;
      if (!track) {
        stopAuto();
        return;
      }

      const maxTrackY = track.offsetTop + track.offsetHeight - window.innerHeight;
      if (window.scrollY >= maxTrackY - 4) {
        stopAuto();
        return;
      }

      window.scrollBy(0, AUTO_SCROLL_SPEED_PX_PER_FRAME);
      rafId = window.requestAnimationFrame(stepScroll);
    };

    rafId = window.requestAnimationFrame(stepScroll);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("wheel", stopAuto);
      window.removeEventListener("touchstart", stopAuto);
    };
  }, [isAutoScrolling]);

  const scrollToChapter = (chapterIndex: number) => {
    setIsAutoScrolling(false);
    const track = trackRef.current;
    const chapter = SCROLL_CHAPTERS[chapterIndex];
    if (!chapter) return;

    if (!track || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      activeIdxRef.current = chapterIndex;
      setActiveIndex(chapterIndex);
      const snappedFrame = chapter.progressCenter * (TOTAL_SEQUENCE_FRAMES - 1);
      currentFrameRef.current = snappedFrame;
      targetFrameRef.current = snappedFrame;
      if (sequenceMode === "canvas") {
        paintCanvasFrame(snappedFrame, true);
      } else if (videoRef.current && durationRef.current > 0) {
        videoRef.current.currentTime = chapter.progressCenter * durationRef.current;
      }
      return;
    }

    const scrollableHeight = Math.max(0, track.offsetHeight - window.innerHeight);
    const targetY = track.offsetTop + scrollableHeight * chapter.progressCenter;
    window.scrollTo({ top: targetY, behavior: "smooth" });
  };

  return (
    <section
      ref={trackRef}
      aria-label="Apresentação da plataforma Softlan TI"
      className="relative w-full md:h-[300vh]"
    >
      <div
        ref={stageRef}
        className="server-tour-stage md:sticky md:top-[4.5rem] h-[78svh] md:h-[calc(100svh-5.75rem)] min-h-[520px] max-h-[820px] w-full rounded-[26px] overflow-hidden border relative bg-[#080a0f] text-white shadow-2xl select-none"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        {sequenceMode === "canvas" && (
          <canvas
            ref={canvasRef}
            data-tour-canvas="true"
            aria-hidden="true"
            className="absolute inset-0 w-full h-full block opacity-100"
          />
        )}

        {sequenceMode === "video" && !videoFailed && (
          <video
            ref={videoRef}
            src={SERVER_TOUR_VIDEO_SRC}
            poster={SERVER_TOUR_POSTER_SRC}
            muted
            playsInline
            preload="auto"
            onLoadedMetadata={(e) => {
              const vid = e.currentTarget;
              if (Number.isFinite(vid.duration) && vid.duration > 0) {
                durationRef.current = vid.duration;
                vid.pause();
                vid.currentTime = 0;
                setVideoReady(true);
              }
            }}
            onError={() => {
              setVideoFailed(true);
              setVideoReady(false);
            }}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
              videoReady ? "opacity-100" : "opacity-0"
            }`}
          />
        )}

        {(sequenceMode === "checking" || (sequenceMode === "video" && !videoReady)) && (
          <img
            ref={fallbackImgRef}
            src={SERVER_TOUR_POSTER_SRC}
            alt="Corredor de servidores monitorado pela Softlan TI"
            loading="eager"
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover will-change-transform"
          />
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-500"
          style={{
            background: isHeroChapter
              ? "linear-gradient(95deg, rgba(8, 10, 15, 0.88) 0%, rgba(8, 10, 15, 0.56) 52%, rgba(8, 10, 15, 0.20) 100%)"
              : "linear-gradient(180deg, rgba(8, 10, 15, 0.30) 0%, rgba(8, 10, 15, 0.05) 45%, rgba(8, 10, 15, 0.84) 100%)",
          }}
        />

        <div className="absolute top-4 inset-x-5 sm:inset-x-7 z-20 flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-[11px] font-mono text-white/85">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span className="font-bold text-white">Softlan TI</span>
            <span className="text-white/40">/</span>
            <span className="tabular-nums-strict text-white/75">
              {currentChapter.stepNumber} · {currentChapter.shortLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsAutoScrolling((prev) => !prev)}
            className="tour-dark-btn hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/20 text-[11px] font-mono text-white transition cursor-pointer"
          >
            {isAutoScrolling ? (
              <>
                <Pause className="w-3 h-3 text-orange-400" />
                Pausar
              </>
            ) : (
              <>
                <Play className="w-3 h-3 text-emerald-400" />
                Tour automático
              </>
            )}
          </button>
        </div>

        <div className="relative z-20 h-full flex flex-col justify-end p-6 sm:p-8 lg:p-10">
          <AnimatePresence mode="wait">
            {isHeroChapter ? (
              <motion.div
                key="chapter-hero"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -18 }}
                transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                className="max-w-2xl space-y-5 my-auto"
              >
                <div className="space-y-3">
                  <h1 className="text-[clamp(2rem,1.25rem+2.5vw,3.45rem)] font-black tracking-tight leading-[1.05] text-white">
                    Relatórios mensais de TI{" "}
                    <span className="theme-accent-text">prontos em PDF.</span>
                  </h1>
                  <p className="text-sm sm:text-base text-slate-200/90 leading-relaxed max-w-[52ch]">
                    Olá, <strong className="text-white">{firstName}</strong>. Reúna os dados do
                    GLPI, Bitdefender, Zabbix e Backblaze B2 em um PDF assinado com{" "}
                    <code className="font-mono text-emerald-300">SHA-256</code> e envie direto por
                    Gmail ou WhatsApp.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onNavigate("audit")}
                    className="ui-btn theme-accent-bg"
                  >
                    <FileText className="w-4 h-4" />
                    Gerar Relatório
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate("whatsapp")}
                    className="tour-dark-btn px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-xs font-semibold text-white inline-flex items-center gap-2 transition cursor-pointer"
                  >
                    <WhatsAppIcon size={15} className="text-emerald-400" />
                    WhatsApp
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate("schedules")}
                    className="tour-dark-btn px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-xs font-semibold text-white inline-flex items-center gap-2 transition cursor-pointer"
                  >
                    <CalendarClock className="w-4 h-4 text-orange-400" />
                    Agendamentos
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate("history")}
                    className="tour-dark-btn px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-xs font-semibold text-white inline-flex items-center gap-2 transition cursor-pointer"
                  >
                    <History className="w-4 h-4 text-slate-300" />
                    Histórico ({historyCount})
                  </button>
                </div>

                <div className="pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-6 text-xs font-mono tabular-nums-strict">
                    <span>
                      <strong className="text-lg text-white mr-1.5">{clientsCount}</strong>
                      <span className="text-slate-300">clientes</span>
                    </span>
                    <span>
                      <strong className="text-lg text-white mr-1.5">{historyCount}</strong>
                      <span className="text-slate-300">PDFs gerados</span>
                    </span>
                    <span>
                      <strong className="text-lg text-white mr-1.5">{templatesCount}</strong>
                      <span className="text-slate-300">modelos</span>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => scrollToChapter(1)}
                    className="tour-dark-btn hidden md:inline-flex items-center gap-1.5 text-[11px] font-mono text-white/85 hover:text-white transition cursor-pointer"
                  >
                    <span>Role para ver como funciona</span>
                    <ArrowDown className="w-3.5 h-3.5 animate-bounce text-orange-400" />
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={`chapter-${currentChapter.id}`}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pr-8"
              >
                <div className="space-y-1.5 max-w-xl">
                  <h2 className="text-[clamp(1.4rem,1.05rem+1.4vw,2.15rem)] font-black tracking-tight leading-tight text-white">
                    {currentChapter.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed">
                    {currentChapter.caption}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleNavigateSafe(currentChapter.targetTab)}
                  className="tour-light-btn px-4 py-2.5 rounded-xl bg-white text-slate-950 hover:bg-slate-100 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 self-start sm:self-end transition cursor-pointer shadow-lg"
                >
                  {currentChapter.ctaLabel}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <nav
          aria-label="Etapas do tour"
          className="absolute right-4 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-2.5"
        >
          {SCROLL_CHAPTERS.map((chapter, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={chapter.id}
                type="button"
                onClick={() => scrollToChapter(idx)}
                title={`${chapter.stepNumber}. ${chapter.shortLabel}`}
                aria-label={`Ir para ${chapter.shortLabel}`}
                aria-current={active ? "step" : undefined}
                className="p-1 cursor-pointer group"
              >
                <span
                  className={`block rounded-full transition-all duration-300 ${
                    active
                      ? "w-1.5 h-7 bg-white shadow-md"
                      : "w-1.5 h-1.5 bg-white/40 group-hover:bg-white/80"
                  }`}
                />
              </button>
            );
          })}
        </nav>

        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-[2px] bg-white/10 z-20"
        >
          <div
            ref={progressBarRef}
            style={{ transform: "scaleX(0)", transformOrigin: "left center" }}
            className="h-full w-full bg-white/85 will-change-transform"
          />
        </div>
      </div>
    </section>
  );
};