import React from "react";
import { ShieldCheck } from "lucide-react";

interface IconProps {
  className?: string;
  size?: number;
}

export const WhatsAppIcon: React.FC<IconProps> = ({ className = "", size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
    <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
  </svg>
);

export const SuperellipseTile: React.FC<{
  size?: "sm" | "md" | "lg";
  tone?: "accent" | "emerald" | "sky" | "amber";
  children: React.ReactNode;
}> = ({ size = "md", tone = "accent", children }) => {
  const dims =
    size === "sm" ? "w-9 h-9 rounded-xl" : size === "lg" ? "w-12 h-12 rounded-2xl" : "w-10 h-10 rounded-xl";
  const toneClass =
    tone === "emerald"
      ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-500"
      : tone === "sky"
        ? "bg-sky-500/15 border-sky-500/30 text-sky-400"
        : tone === "amber"
          ? "bg-amber-500/15 border-amber-500/30 text-amber-400"
          : "theme-pill theme-accent-text";

  return (
    <div className={`${dims} border flex items-center justify-center shrink-0 ${toneClass}`}>
      {children}
    </div>
  );
};

export const IconGlpiService: React.FC<IconProps> = ({ className = "w-5 h-5" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="3" y="4" width="18" height="12" rx="2.5" />
    <path d="M8 20h8M12 16v4M7 9h4M7 12h7" />
    <circle cx="16.5" cy="10.5" r="1.5" />
  </svg>
);

export const IconBitdefenderShield: React.FC<IconProps> = ({ className = "w-5 h-5" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 2.5L4.5 6v6.2c0 5.1 3.2 9.4 7.5 10.8 4.3-1.4 7.5-5.7 7.5-10.8V6L12 2.5z" />
    <path d="M9.5 12.2l1.8 1.8 3.6-3.8" />
  </svg>
);

export const IconBackupVault: React.FC<IconProps> = ({ className = "w-5 h-5" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <circle cx="12" cy="12" r="3.5" />
    <path d="M12 8.5V7M12 17v-1.5M8.5 12H7M17 12h-1.5" />
  </svg>
);

export const IconProvimentoCnj: React.FC<IconProps> = ({ className = "w-5 h-5" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 3l7 3v5c0 4.8-3 8.9-7 10-4-1.1-7-5.2-7-10V6l7-3z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
);

export const RackServerIcon: React.FC<IconProps> = ({ className = "w-4 h-4" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="3" y="3" width="18" height="7" rx="2" />
    <rect x="3" y="14" width="18" height="7" rx="2" />
    <circle cx="7" cy="6.5" r="1" />
    <circle cx="7" cy="17.5" r="1" />
    <path d="M11 6.5h6M11 17.5h6" />
  </svg>
);

export const WorkstationDesktopIcon: React.FC<IconProps> = ({ className = "w-4 h-4" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="2" y="3" width="20" height="14" rx="2.5" />
    <path d="M8 21h8M12 17v4" />
  </svg>
);

export const EndpointAntivirusIcon: React.FC<IconProps> = ({ className = "w-3.5 h-3.5" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 2L4 5.5v6.5c0 5 3.5 9.2 8 10.5 4.5-1.3 8-5.5 8-10.5V5.5L12 2z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
);

export const CloudStorageNasIcon: React.FC<IconProps> = ({ className = "w-4 h-4" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
  </svg>
);

export const ExternalBackupDriveIcon: React.FC<IconProps> = ({ className = "w-4 h-4" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="4" y="4" width="16" height="16" rx="2.5" />
    <path d="M4 14h16" />
    <circle cx="8" cy="17" r="1" />
  </svg>
);

export const CryptographicAuditSeal: React.FC<{ hash: string }> = ({ hash }) => (
  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-mono text-emerald-400">
    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
    <span>SHA-256: {hash ? `${hash.slice(0, 20)}...` : "ASSINADO"}</span>
  </div>
);

export const EmptyAuditStudioIllustration: React.FC = () => (
  <div className="mx-auto w-14 h-14 rounded-2xl theme-pill flex items-center justify-center">
    <IconGlpiService className="w-7 h-7 theme-accent-text opacity-80" />
  </div>
);

export const EmptyHistoryVaultIllustration: React.FC = () => (
  <div className="mx-auto w-14 h-14 rounded-2xl theme-pill flex items-center justify-center">
    <IconBackupVault className="w-7 h-7 theme-accent-text opacity-80" />
  </div>
);

export const GlpiIcon = IconGlpiService;
export const BitdefenderIcon = IconBitdefenderShield;
export const ZabbixIcon = IconBackupVault;