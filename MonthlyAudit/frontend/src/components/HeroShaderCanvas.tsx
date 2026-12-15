import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { AppTheme } from "../types/audit";

const THEME_PALETTES: Record<
  AppTheme,
  {
    base: [number, number, number];
    glow: [number, number, number];
    line: [number, number, number];
  }
> = {
  softlan: {
    base: [0.055, 0.067, 0.094],
    glow: [0.918, 0.345, 0.047],
    line: [0.984, 0.573, 0.235],
  },
  "liquid-glass": {
    base: [0.045, 0.048, 0.055],
    glow: [0.84, 0.86, 0.90],
    line: [0.94, 0.95, 0.98],
  },
  claymorphism: {
    base: [0.925, 0.933, 1.0],
    glow: [0.357, 0.298, 0.902],
    line: [0.545, 0.502, 0.976],
  },
  brutalism: {
    base: [1.0, 0.992, 0.969],
    glow: [0.961, 0.62, 0.043],
    line: [0.063, 0.725, 0.506],
  },
  "editorial-navy": {
    base: [0.973, 0.976, 0.98],
    glow: [0.106, 0.149, 0.231],
    line: [1.0, 0.42, 0.0],
  },
  "cobalt-mint": {
    base: [0.945, 0.961, 0.976],
    glow: [0.118, 0.251, 0.686],
    line: [0.063, 0.725, 0.506],
  },
  "obsidian-gold": {
    base: [0.071, 0.071, 0.071],
    glow: [0.165, 0.165, 0.165],
    line: [0.831, 0.686, 0.216],
  },
  "sage-terracotta": {
    base: [0.961, 0.961, 0.941],
    glow: [0.29, 0.42, 0.365],
    line: [0.784, 0.427, 0.318],
  },
  "crimson-amber": {
    base: [1.0, 0.992, 0.969],
    glow: [0.608, 0.11, 0.11],
    line: [0.961, 0.62, 0.043],
  },
  "amethyst-magenta": {
    base: [1.0, 1.0, 1.0],
    glow: [0.298, 0.114, 0.584],
    line: [0.925, 0.282, 0.6],
  },
  minimalism: {
    base: [0.973, 0.965, 0.949],
    glow: [0.486, 0.290, 0.176],
    line: [0.65, 0.60, 0.54],
  },
  light: {
    base: [0.957, 0.965, 0.980],
    glow: [0.145, 0.388, 0.922],
    line: [0.580, 0.639, 0.722],
  },
  dark: {
    base: [0.043, 0.051, 0.071],
    glow: [0.388, 0.400, 0.945],
    line: [0.506, 0.549, 0.973],
  },
};

export function setGlobalShaderLoading(active: boolean) {
  window.dispatchEvent(new CustomEvent("softlan:loading", { detail: active }));
}

const VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;
  uniform float uTime;
  uniform float uAspect;
  uniform float uLoading;
  uniform float uInteractive;
  uniform vec2 uMouse;
  uniform vec3 uBaseColor;
  uniform vec3 uGlowColor;
  uniform vec3 uLineColor;
  varying vec2 vUv;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(
      0.211324865405187,
      0.366025403784439,
      -0.577350269189626,
      0.024390243902439
    );
    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m * m;
    m = m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
    vec3 g;
    g.x  = a0.x  * x0.x  + h.x  * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  void main() {
    vec2 centered = (vUv - 0.5) * vec2(uAspect, 1.0);
    vec2 mouseOffset = (uMouse - 0.5) * vec2(uAspect, 1.0) * 0.22 * uInteractive;

    float n1 = snoise(centered * 1.45 + vec2(uTime * 0.04, -uTime * 0.03) + mouseOffset);
    float n2 = snoise(centered * 2.65 - vec2(uTime * 0.028, uTime * 0.045) - mouseOffset * 0.5);
    float field = 0.5 + (0.35 * n1 + 0.15 * n2) * uInteractive;

    float activeLoad = uLoading * uInteractive;
    float contour = abs(sin(field * (15.707963 + activeLoad * 4.5)));
    float line = smoothstep(0.105 + activeLoad * 0.03, 0.012, contour) * uInteractive;

    float distCenter = length(centered);
    float pulseWave = smoothstep(0.18, 0.0, abs(fract(distCenter * 0.7 - uTime * 0.45) - 0.5)) * activeLoad;

    float distMouse = length(centered - mouseOffset * 1.35);
    float radialGlow = exp(-distMouse * 2.0) * uInteractive;

    vec3 activeColor = mix(uBaseColor, uGlowColor, clamp(field, 0.0, 1.0) * (0.62 + activeLoad * 0.22));
    activeColor = mix(activeColor, uLineColor, line * (0.28 + radialGlow * 0.42 + activeLoad * 0.28));
    activeColor = mix(activeColor, uLineColor, radialGlow * 0.08 + pulseWave * 0.22);

    vec3 calmColor = mix(uBaseColor, uGlowColor, 0.08 * (1.0 - distCenter * 0.35));
    vec3 finalColor = mix(calmColor, activeColor, uInteractive);

    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

export function HeroShaderCanvas({
  theme = "softlan",
  isLoading = false,
  interactive = true,
}: {
  theme?: AppTheme;
  isLoading?: boolean;
  interactive?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const targetPaletteRef = useRef(THEME_PALETTES[theme] || THEME_PALETTES.softlan);
  const targetLoadingRef = useRef(isLoading ? 1 : 0);
  const targetInteractiveRef = useRef(interactive ? 1 : 0);
  const wakeLoopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    targetPaletteRef.current = THEME_PALETTES[theme] || THEME_PALETTES.softlan;
    wakeLoopRef.current?.();
  }, [theme]);

  useEffect(() => {
    targetLoadingRef.current = isLoading ? 1 : 0;
    if (interactive) {
      wakeLoopRef.current?.();
    }
  }, [isLoading, interactive]);

  useEffect(() => {
    targetInteractiveRef.current = interactive ? 1 : 0;
    wakeLoopRef.current?.();
  }, [interactive]);

  useEffect(() => {
    const onGlobalLoading = (e: Event) => {
      const custom = e as CustomEvent<boolean>;
      targetLoadingRef.current = custom.detail ? 1 : 0;
      if (targetInteractiveRef.current > 0) {
        wakeLoopRef.current?.();
      }
    };
    window.addEventListener("softlan:loading", onGlobalLoading);
    return () => window.removeEventListener("softlan:loading", onGlobalLoading);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduceMotion = motionQuery.matches;

    const getBoxSize = () => ({
      width: container.clientWidth || document.documentElement.clientWidth || window.innerWidth,
      height: container.clientHeight || document.documentElement.clientHeight || window.innerHeight,
    });

    const { width, height } = getBoxSize();
    const initialPal = targetPaletteRef.current;

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "low-power",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const targetMouse = new THREE.Vector2(0.5, 0.5);

    const uniforms = {
      uTime: { value: 0 },
      uAspect: { value: width / Math.max(height, 1) },
      uLoading: { value: targetLoadingRef.current },
      uInteractive: { value: targetInteractiveRef.current },
      uMouse: { value: new THREE.Vector2(0.5, 0.5) },
      uBaseColor: { value: new THREE.Color(...initialPal.base) },
      uGlowColor: { value: new THREE.Color(...initialPal.glow) },
      uLineColor: { value: new THREE.Color(...initialPal.line) },
    };

    const targetBase = new THREE.Color();
    const targetGlow = new THREE.Color();
    const targetLine = new THREE.Color();

    const geometry = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
    });
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);

    const renderStaticFrame = () => {
      const pal = targetPaletteRef.current;
      uniforms.uInteractive.value = targetInteractiveRef.current;
      uniforms.uBaseColor.value.setRGB(...pal.base);
      uniforms.uGlowColor.value.setRGB(...pal.glow);
      uniforms.uLineColor.value.setRGB(...pal.line);
      renderer.render(scene, camera);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (reduceMotion || targetInteractiveRef.current <= 0.01) return;
      const box = getBoxSize();
      targetMouse.set(
        e.clientX / Math.max(box.width, 1),
        1.0 - e.clientY / Math.max(box.height, 1)
      );
    };

    const onResize = () => {
      const box = getBoxSize();
      renderer.setSize(box.width, box.height, false);
      uniforms.uAspect.value = box.width / Math.max(box.height, 1);
      renderStaticFrame();
    };

    let animId = 0;
    let lastTime = performance.now();

    const stopLoop = () => {
      if (animId) {
        cancelAnimationFrame(animId);
        animId = 0;
      }
    };

    const renderLoop = (now: number) => {
      if (document.hidden || reduceMotion) {
        animId = 0;
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      uniforms.uInteractive.value +=
        (targetInteractiveRef.current - uniforms.uInteractive.value) * 0.09;

      uniforms.uLoading.value += (targetLoadingRef.current - uniforms.uLoading.value) * 0.06;
      const speedMultiplier = 1.0 + uniforms.uLoading.value * 2.8;
      uniforms.uTime.value += dt * speedMultiplier * Math.max(uniforms.uInteractive.value, 0.05);

      if (targetInteractiveRef.current <= 0.01) {
        targetMouse.set(0.5, 0.5);
      }
      uniforms.uMouse.value.lerp(targetMouse, 0.06);

      const pal = targetPaletteRef.current;
      targetBase.setRGB(...pal.base);
      targetGlow.setRGB(...pal.glow);
      targetLine.setRGB(...pal.line);

      uniforms.uBaseColor.value.lerp(targetBase, 0.05);
      uniforms.uGlowColor.value.lerp(targetGlow, 0.05);
      uniforms.uLineColor.value.lerp(targetLine, 0.05);

      renderer.render(scene, camera);

      const colorDiff =
        Math.abs(uniforms.uBaseColor.value.r - targetBase.r) +
        Math.abs(uniforms.uBaseColor.value.g - targetBase.g) +
        Math.abs(uniforms.uBaseColor.value.b - targetBase.b);

      // Pausa o loop da GPU assim que o fundo estático termina a transição
      if (
        targetInteractiveRef.current === 0 &&
        uniforms.uInteractive.value < 0.004 &&
        colorDiff < 0.004
      ) {
        uniforms.uInteractive.value = 0;
        renderer.render(scene, camera);
        animId = 0;
        return;
      }

      animId = requestAnimationFrame(renderLoop);
    };

    const startLoop = () => {
      if (reduceMotion) {
        stopLoop();
        renderStaticFrame();
        return;
      }
      if (!document.hidden && !animId) {
        lastTime = performance.now();
        animId = requestAnimationFrame(renderLoop);
      }
    };

    wakeLoopRef.current = startLoop;

    const onVisibilityChange = () => {
      if (document.hidden) stopLoop();
      else startLoop();
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      reduceMotion = e.matches;
      startLoop();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibilityChange);
    motionQuery.addEventListener("change", onMotionChange);

    startLoop();

    return () => {
      stopLoop();
      wakeLoopRef.current = null;
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      motionQuery.removeEventListener("change", onMotionChange);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        overflow: "hidden",
        zIndex: 0,
        pointerEvents: "none",
      }}
      aria-hidden="true"
    />
  );
}