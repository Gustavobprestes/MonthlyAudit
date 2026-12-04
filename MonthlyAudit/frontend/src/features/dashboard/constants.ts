import type { AppTheme } from "../../types/audit";

export const THEMES: {
  value: AppTheme;
  label: string;
  sublabel: string;
  swatches?: string[];
}[] = [
  { value: "softlan", label: "Softlan Obsidian", sublabel: "Padrão Escuro & Laranja" },
  {
    value: "midnight-emerald",
    label: "Midnight Emerald",
    sublabel: "Verde Esmeralda Profundo",
    swatches: ["#071D16", "#0E3B2E", "#174D38", "#2E7D5B", "#5EBE97", "#D6F7E8"],
  },
  {
    value: "sunset-coral",
    label: "Sunset Coral",
    sublabel: "Coral Quente & Carmim",
    swatches: ["#351016", "#A52E36", "#E25454", "#FF806A", "#FFB29D", "#FFE5DE"],
  },
  {
    value: "amethyst",
    label: "Amethyst",
    sublabel: "Ametista & Violeta Moderno",
    swatches: ["#24103D", "#4B1E7A", "#7038A5", "#A56DE2", "#D6B6F5", "#F3E8FF"],
  },
  {
    value: "royal-sapphire",
    label: "Royal Sapphire",
    sublabel: "Safira Real Premium",
    swatches: ["#091747", "#0D2C8E", "#1746A2", "#3B82F6", "#7DB2FF", "#E6F0FF"],
  },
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