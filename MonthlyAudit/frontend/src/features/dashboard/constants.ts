import type { AppTheme } from "../../types/audit";

export const THEMES: { value: AppTheme; label: string; sublabel: string }[] = [
  { value: "softlan", label: "Softlan Obsidian", sublabel: "Padrão Escuro & Laranja" },
  { value: "dracula", label: "Dracula", sublabel: "Roxo & Rosa Vampiro" },
  { value: "glass", label: "Liquid Glass", sublabel: "Transparência Cristalina" },
  { value: "dark", label: "Dark Carbon", sublabel: "Grafite Minimalista" },
  { value: "light", label: "Executive Light", sublabel: "Claro Corporativo" },
  { value: "cloud", label: "Sky Cloud", sublabel: "Azul Céu Suave" },
  { value: "cyberpunk", label: "Cyberpunk 2077", sublabel: "Neon Amarelo & Ciano" },
];

export function normalizeSearch(text: string): string {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function isServerAsset(name: string, os: string): boolean {
  const combined = `${name} ${os}`.toLowerCase();
  return (
    combined.includes("server") ||
    combined.includes("srv") ||
    combined.includes("linux") ||
    combined.includes("debian") ||
    combined.includes("ubuntu") ||
    combined.includes("proxmox") ||
    combined.includes("vmware") ||
    combined.includes("hyper-v")
  );
}