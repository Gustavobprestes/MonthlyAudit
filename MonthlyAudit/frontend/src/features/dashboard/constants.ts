import type { AppTheme } from "../../types/audit";

export const THEMES: {
  value: AppTheme;
  label: string;
  sublabel: string;
  swatches: [string, string, string]; // [60% Fundo, 30% Apoio, 10% Acento]
}[] = [
  {
    value: "softlan",
    label: "Softlan",
    sublabel: "Escuro Corporativo & Laranja",
    swatches: ["#0E1117", "#171D28", "#EA580C"],
  },
  {
    value: "liquid-glass",
    label: "Liquid Glass",
    sublabel: "Vidro Líquido Incolor & Ótico",
    swatches: ["#0B0C0F", "#9CA3AF", "#FFFFFF"],
  },
  {
    value: "claymorphism",
    label: "Claymorphism",
    sublabel: "Pastéis 3D Táteis & Color Grading",
    swatches: ["#ECE8F4", "#E3EFEA", "#D65A47"],
  },
  {
    value: "brutalism",
    label: "Neo-Brutalism",
    sublabel: "Creme, Mostarda & Menta Rígido",
    swatches: ["#FFFDF7", "#F59E0B", "#10B981"],
  },
  {
    value: "editorial-navy",
    label: "Navy Pulse",
    sublabel: "Branco Gelo, Azul Marinho & Laranja",
    swatches: ["#F8F9FA", "#1B263B", "#FF6B00"],
  },
  {
    value: "cobalt-mint",
    label: "Cobalt Mint",
    sublabel: "Cinza Claro, Azul Royal & Verde Menta",
    swatches: ["#F1F5F9", "#1E40AF", "#10B981"],
  },
  {
    value: "obsidian-gold",
    label: "Obsidian Gold",
    sublabel: "Preto Fosco, Chumbo & Dourado",
    swatches: ["#121212", "#2A2A2A", "#D4AF37"],
  },
  {
    value: "sage-terracotta",
    label: "Sage & Terracotta",
    sublabel: "Bege Areia, Verde Sálvia & Terracota",
    swatches: ["#F5F5F0", "#4A6B5D", "#C86D51"],
  },
  {
    value: "crimson-amber",
    label: "Crimson Amber",
    sublabel: "Creme, Carmim & Âmbar",
    swatches: ["#FFFDF7", "#9B1C1C", "#F59E0B"],
  },
  {
    value: "amethyst-magenta",
    label: "Amethyst Pop",
    sublabel: "Branco Puro, Roxo Profundo & Magenta",
    swatches: ["#FFFFFF", "#4C1D95", "#EC4899"],
  },
  {
    value: "minimalism",
    label: "Minimalism",
    sublabel: "Linho Quente, Algodão & Cedro",
    swatches: ["#F3EDE2", "#E8DFD1", "#7A4B31"],
  },
  {
    value: "light",
    label: "Light",
    sublabel: "Marfim Suave & Leitura Confortável",
    swatches: ["#EFECE6", "#FAF8F4", "#2454B5"],
  },
  {
    value: "dark",
    label: "Dark",
    sublabel: "Grafite Linear & Índigo Preciso",
    swatches: ["#0D0F14", "#161922", "#5E6AD2"],
  },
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