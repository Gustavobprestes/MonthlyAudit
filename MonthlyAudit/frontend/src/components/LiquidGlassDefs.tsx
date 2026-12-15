import { useEffect, useState } from "react";

interface LiquidGlassDefsProps {
  active: boolean;
}

const DISPLACEMENT_MAP_SIZE = 128;
const SQUIRCLE_RIM_START = 0.68;

function buildOpticalRefractionMap(
  size = DISPLACEMENT_MAP_SIZE,
  rimStart = SQUIRCLE_RIM_START
): string {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const half = size / 2;

  for (let y = 0; y < size; y++) {
    const ny = (y + 0.5 - half) / half;
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5 - half) / half;
      const idx = (y * size + x) * 4;

      const squircle = Math.pow(
        Math.pow(Math.abs(nx), 4.4) + Math.pow(Math.abs(ny), 4.4),
        1 / 4.4
      );

      let redChannel = 128;
      let greenChannel = 128;

      if (squircle > rimStart) {
        const progress = Math.min(1, (squircle - rimStart) / (1 - rimStart));
        const bend = Math.pow(Math.sin(progress * Math.PI * 0.5), 1.15);
        const magnitude = Math.hypot(nx, ny) || 1;
        const unitX = nx / magnitude;
        const unitY = ny / magnitude;

        redChannel = Math.max(0, Math.min(255, Math.round(128 - unitX * bend * 124)));
        greenChannel = Math.max(0, Math.min(255, Math.round(128 - unitY * bend * 124)));
      } else {
        redChannel = Math.max(0, Math.min(255, Math.round(128 - nx * 4)));
        greenChannel = Math.max(0, Math.min(255, Math.round(128 - ny * 4)));
      }

      data[idx] = redChannel;
      data[idx + 1] = greenChannel;
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL("image/png");
}

function supportsChromiumSvgBackdrop(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  const ua = navigator.userAgent;
  const isChromium =
    (/Chrome|Chromium|Edg|OPR|Brave/.test(ua) || "chrome" in window) &&
    !/Firefox|FxiOS|CriOS/.test(ua);
  const isSafariOnly =
    /Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR|Brave/.test(ua);
  return isChromium && !isSafariOnly;
}

export function LiquidGlassDefs({ active }: LiquidGlassDefsProps) {
  const [mapDataUrl, setMapDataUrl] = useState<string>("");

  useEffect(() => {
    const root = document.documentElement;
    if (!active) {
      delete root.dataset.liquidEngine;
      return;
    }

    const reducedTransparency = window.matchMedia(
      "(prefers-reduced-transparency: reduce)"
    ).matches;

    if (!reducedTransparency && supportsChromiumSvgBackdrop()) {
      setMapDataUrl((prev) => prev || buildOpticalRefractionMap());
      root.dataset.liquidEngine = "svg";
    } else {
      root.dataset.liquidEngine = "css";
    }

    return () => {
      delete root.dataset.liquidEngine;
    };
  }, [active]);

  if (!active || !mapDataUrl) return null;

  return (
    <svg
      width="0"
      height="0"
      aria-hidden="true"
      focusable="false"
      style={{ position: "absolute", width: 0, height: 0, pointerEvents: "none" }}
    >
      <defs>
        {/* Refração ótica cristalina sem blur interno (zero aspecto embaçado) */}
        <filter
          id="softlan-liquid-glass"
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            href={mapDataUrl}
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            preserveAspectRatio="none"
            result="dispMap"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="dispMap"
            scale="38"
            xChannelSelector="R"
            yChannelSelector="G"
            result="refracted"
          />
          <feColorMatrix in="refracted" type="saturate" values="1.26" result="finalGlass" />
        </filter>

        <filter
          id="softlan-liquid-pill"
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            href={mapDataUrl}
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            preserveAspectRatio="none"
            result="dispMap"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="dispMap"
            scale="24"
            xChannelSelector="R"
            yChannelSelector="G"
            result="disp"
          />
          <feColorMatrix in="disp" type="saturate" values="1.22" result="vivid" />
        </filter>
      </defs>
    </svg>
  );
}