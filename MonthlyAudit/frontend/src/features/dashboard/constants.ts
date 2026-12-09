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
    sublabel: "Creme, Lavanda & Coral Rígido",
    swatches: ["#FAF0CA", "#DDD6FE", "#FF5E5B"],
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