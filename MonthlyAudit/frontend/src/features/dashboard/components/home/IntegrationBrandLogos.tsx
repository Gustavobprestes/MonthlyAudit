import React, { useState } from "react";

export type IntegrationBrandKey =
  | "glpi"
  | "bitdefender"
  | "zabbix"
  | "backblaze"
  | "gmail"
  | "digisac"
  | "whatsapp";

interface BrandMetadata {
  key: IntegrationBrandKey;
  name: string;
  shortName: string;
  brandColor: string;
  localSvgPath: string;
}

export const INTEGRATION_BRANDS: Record<IntegrationBrandKey, BrandMetadata> = {
  glpi: {
    key: "glpi",
    name: "GLPI Service Desk & Inventário",
    shortName: "GLPI",
    brandColor: "#0EA5E9",
    localSvgPath: "/assets/logos/glpi.svg",
  },
  bitdefender: {
    key: "bitdefender",
    name: "Bitdefender GravityZone EDR",
    shortName: "Bitdefender",
    brandColor: "#ED1C24",
    localSvgPath: "/assets/logos/bitdefender.svg",
  },
  zabbix: {
    key: "zabbix",
    name: "Zabbix Enterprise Monitoring",
    shortName: "Zabbix",
    brandColor: "#D40000",
    localSvgPath: "/assets/logos/zabbix.svg",
  },
  backblaze: {
    key: "backblaze",
    name: "Backblaze B2 Cloud Storage",
    shortName: "Backblaze B2",
    brandColor: "#E21E29",
    localSvgPath: "/assets/logos/backblaze.svg",
  },
  gmail: {
    key: "gmail",
    name: "Google Gmail OAuth 2.0",
    shortName: "Gmail",
    brandColor: "#EA4335",
    localSvgPath: "/assets/logos/gmail.svg",
  },
  digisac: {
    key: "digisac",
    name: "Digisac API Oficial",
    shortName: "Digisac",
    brandColor: "#0284C7",
    localSvgPath: "/assets/logos/digisac.svg",
  },
  whatsapp: {
    key: "whatsapp",
    name: "WhatsApp Business",
    shortName: "WhatsApp",
    brandColor: "#25D366",
    localSvgPath: "/assets/logos/whatsapp.svg",
  },
};

function renderInlineBrandSvg(brand: IntegrationBrandKey, size: number) {
  switch (brand) {
    case "gmail":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M3.5 19.5V9.2L12 15.4L20.5 9.2V19.5C20.5 20.1 20 20.5 19.5 20.5H17.2V12.5L12 16.3L6.8 12.5V20.5H4.5C4 20.5 3.5 20.1 3.5 19.5Z"
            fill="#4285F4"
          />
          <path d="M17.2 12.5V20.5H19.5C20 20.5 20.5 20.1 20.5 19.5V9.2L17.2 12.5Z" fill="#34A853" />
          <path
            d="M17.2 6.8V12.5L20.5 9.2V7.2C20.5 5.4 18.4 4.4 17 5.5L17.2 6.8Z"
            fill="#FBBC05"
          />
          <path d="M6.8 12.5V6.8L12 10.7L17.2 6.8V12.5L12 16.3L6.8 12.5Z" fill="#EA4335" />
          <path
            d="M3.5 7.2V9.2L6.8 12.5V6.8L7 5.5C5.6 4.4 3.5 5.4 3.5 7.2Z"
            fill="#C5221F"
          />
        </svg>
      );

    case "whatsapp":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 9.27 20.92 6.78 19.05 4.91C17.18 3.04 14.69 2 12.04 2Z"
            fill="#25D366"
          />
          <path
            d="M17.47 14.38C17.17 14.23 15.7 13.51 15.42 13.41C15.15 13.31 14.95 13.26 14.75 13.56C14.55 13.86 13.98 14.53 13.81 14.73C13.64 14.93 13.46 14.96 13.16 14.81C12.86 14.66 11.9 14.34 10.76 13.33C9.88 12.54 9.28 11.57 9.1 11.27C8.93 10.97 9.08 10.81 9.23 10.66C9.37 10.52 9.53 10.31 9.68 10.14C9.83 9.96 9.88 9.84 9.98 9.64C10.08 9.44 10.03 9.27 9.95 9.12C9.88 8.97 9.28 7.5 9.03 6.9C8.79 6.32 8.54 6.4 8.36 6.39H7.79C7.59 6.39 7.27 6.46 7 6.76C6.73 7.06 5.96 7.78 5.96 9.24C5.96 10.7 7.03 12.11 7.18 12.31C7.33 12.51 9.28 15.52 12.27 16.81C12.98 17.12 13.54 17.3 13.97 17.44C14.69 17.67 15.34 17.64 15.85 17.56C16.43 17.47 17.62 16.84 17.87 16.14C18.12 15.44 18.12 14.85 18.04 14.72C17.97 14.6 17.77 14.53 17.47 14.38Z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case "bitdefender":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4.5 3.5H19.5V12.2C19.5 16.8 16.2 20.1 12 21.5C7.8 20.1 4.5 16.8 4.5 12.2V3.5Z"
            fill="#ED1C24"
          />
          <path
            d="M8.5 7.5H12.9C14.7 7.5 15.8 8.4 15.8 9.9C15.8 10.9 15.2 11.7 14.2 12C15.4 12.3 16.2 13.2 16.2 14.4C16.2 16.1 14.9 17.1 12.8 17.1H8.5V7.5ZM10.7 11.3H12.5C13.3 11.3 13.7 10.9 13.7 10.2C13.7 9.6 13.3 9.2 12.5 9.2H10.7V11.3ZM10.7 15.3H12.7C13.6 15.3 14.1 14.9 14.1 14.1C14.1 13.4 13.6 13 12.7 13H10.7V15.3Z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case "zabbix":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="2.5" y="2.5" width="19" height="19" rx="3.5" fill="#D40000" />
          <path
            d="M7.2 7H16.8V8.9L10.1 15.3H16.9V17.2H7.1V15.3L13.8 8.9H7.2V7Z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case "backblaze":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12.6 2.3C14.7 5.2 17.8 8.2 17.8 13C17.8 16.9 15.1 20.6 11.8 21.7C13.1 19.6 13.4 17.4 12.4 15.4C11.9 17.2 10.5 18.2 9.7 19.8C7.4 18.2 6.2 15.7 6.2 12.8C6.2 8.7 9.4 5.7 12.6 2.3Z"
            fill="#E21E29"
          />
          <path
            d="M11.6 10.2C12.7 11.7 13.8 13.2 13.8 15.2C13.8 16.9 12.8 18.4 11.4 19.3C10.1 18.3 9.4 16.9 9.4 15.4C9.4 13.5 10.6 11.9 11.6 10.2Z"
            fill="#FFFFFF"
            fillOpacity="0.92"
          />
        </svg>
      );

    case "glpi":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" fill="#0EA5E9" />
          <path
            d="M15.8 14.7C17 14.5 17.9 13.5 17.9 12.2C17.9 10.8 16.8 9.7 15.4 9.7C15.2 9.7 15 9.7 14.8 9.8C14.2 8.2 12.7 7.1 10.9 7.1C8.6 7.1 6.7 8.9 6.7 11.2C6.7 11.4 6.7 11.7 6.8 11.9C5.9 12.3 5.3 13.2 5.3 14.2C5.3 15.6 6.4 16.7 7.8 16.7H15.2"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="13.2" r="1.4" fill="#FFFFFF" />
        </svg>
      );

    case "digisac":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="2.5" y="2.5" width="19" height="19" rx="6" fill="#0284C7" />
          <path
            d="M8.2 7.5H12.1C14.9 7.5 16.8 9.3 16.8 12C16.8 14.7 14.9 16.5 12.1 16.5H8.2V7.5ZM10.4 9.6V14.4H12C13.6 14.4 14.5 13.5 14.5 12C14.5 10.5 13.6 9.6 12 9.6H10.4Z"
            fill="#FFFFFF"
          />
        </svg>
      );
  }
}

interface IntegrationBrandMarkProps {
  brand: IntegrationBrandKey;
  size?: number;
  className?: string;
}

export const IntegrationBrandMark: React.FC<IntegrationBrandMarkProps> = ({
  brand,
  size = 20,
  className = "",
}) => {
  const meta = INTEGRATION_BRANDS[brand];
  const [useInlineFallback, setUseInlineFallback] = useState(false);

  if (useInlineFallback) {
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 ${className}`}
        style={{ width: size, height: size }}
      >
        {renderInlineBrandSvg(brand, size)}
      </span>
    );
  }

  return (
    <img
      src={meta.localSvgPath}
      alt={meta.shortName}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      onError={() => setUseInlineFallback(true)}
      className={`object-contain shrink-0 ${className}`}
      style={{ width: size, height: size }}
    />
  );
};

interface IntegrationBrandChipProps {
  brand: IntegrationBrandKey;
  sublabel?: string;
  className?: string;
}

export const IntegrationBrandChip: React.FC<IntegrationBrandChipProps> = ({
  brand,
  sublabel,
  className = "",
}) => {
  const meta = INTEGRATION_BRANDS[brand];
  return (
    <div
      className={`px-3.5 py-2.5 rounded-2xl border theme-pill flex items-center gap-3 ${className}`}
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <span
        className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface-strong)",
        }}
      >
        <IntegrationBrandMark brand={brand} size={22} />
      </span>
      <div className="min-w-0 leading-tight">
        <div className="text-xs font-bold truncate">{meta.shortName}</div>
        {sublabel && (
          <div className="text-[11px] font-mono theme-text-muted truncate mt-0.5">
            {sublabel}
          </div>
        )}
      </div>
    </div>
  );
};