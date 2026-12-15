import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Lock, Scale, ShieldCheck } from "lucide-react";
import { GlobalMotionFx } from "../components/GlobalMotionFx";
import { HeroShaderCanvas } from "../components/HeroShaderCanvas";
import { LgpdPrivacyModal } from "../components/LgpdPrivacyModal";
import { SoftlanBrand } from "../components/SoftlanBrand";
import {
  IconBackupVault,
  IconBitdefenderShield,
  IconProvimentoCnj,
} from "../components/SoftlanSystemIcons";
import { apiFetch } from "../lib/api";
import { loadFxPreferences } from "../lib/fxPrefs";
import { SOFTLAN_EASE } from "../lib/motion";
import type { AppTheme, UserProfile } from "../types/audit";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (cfg: {
            client_id: string;
            callback: (res: { credential: string }) => void;
            hd?: string;
          }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

interface LoginPageProps {
  onSuccess: (user: UserProfile) => void;
}

const AUDIT_HIGHLIGHTS = [
  {
    name: "Chamados e inventário",
    detail: "Dados organizados por cliente direto do GLPI e conformidade CNJ.",
    status: "Integrado",
    Icon: IconProvimentoCnj,
  },
  {
    name: "Proteção de máquinas",
    detail: "Licenças ativas e status de segurança do Bitdefender em cada estação.",
    status: "Monitorado",
    Icon: IconBitdefenderShield,
  },
  {
    name: "Backups e discos",
    detail: "Calendário diário de cópias locais e em nuvem no Backblaze B2.",
    status: "Verificado",
    Icon: IconBackupVault,
  },
] as const;

const LIGHT_THEMES: ReadonlyArray<AppTheme> = [
  "light",
  "minimalism",
  "claymorphism",
  "brutalism",
  "editorial-navy",
  "cobalt-mint",
  "sage-terracotta",
  "crimson-amber",
  "amethyst-magenta",
];

export function LoginPage({ onSuccess }: LoginPageProps) {
  const googleBtnRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const savedTheme = (localStorage.getItem("softlan_theme") as AppTheme) || "softlan";
  const fxPrefs = loadFxPreferences();
  const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || "")
    .trim()
    .replace(/^['"]|['"]$/g, "");
  const isLightTheme = LIGHT_THEMES.includes(savedTheme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", savedTheme);
  }, [savedTheme]);

  useEffect(() => {
    if (!clientId) return;

    const initGoogle = () => {
      if (!window.google || !googleBtnRef.current) return;
      googleBtnRef.current.replaceChildren();

      window.google.accounts.id.initialize({
        client_id: clientId,
        hd: "softlanti.com.br",
        callback: async (response) => {
          setLoading(true);
          setError(null);
          try {
            const data = await apiFetch<{ user: UserProfile }>("/api/v1/auth/google", {
              method: "POST",
              body: JSON.stringify({ credential: response.credential }),
            });
            onSuccess(data.user);
          } catch (err) {
            setError(
              err instanceof Error
                ? err.message
                : "Não foi possível entrar agora. Tente novamente com sua conta @softlanti.com.br."
            );
          } finally {
            setLoading(false);
          }
        },
      });

      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: isLightTheme ? "outline" : "filled_black",
        size: "large",
        shape: "rectangular",
        width: 310,
        text: "signin_with",
      });
    };

    const timer = window.setInterval(() => {
      if (window.google) {
        window.clearInterval(timer);
        initGoogle();
      }
    }, 150);

    return () => window.clearInterval(timer);
  }, [clientId, onSuccess, isLightTheme]);

  return (
    <div className="relative min-h-[100svh] w-full flex flex-col justify-between px-[var(--gutter-inline)] py-4 sm:py-5 overflow-x-clip">
      <GlobalMotionFx interactive={true} />

      {loading && (
        <div
          className="route-progress-bar"
          role="progressbar"
          aria-label="Entrando no portal"
        />
      )}

      <HeroShaderCanvas
        theme={savedTheme}
        isLoading={loading}
        interactive={fxPrefs.backgroundShader}
      />

      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1]"
        style={{
          background:
            "radial-gradient(circle at 24% 36%, transparent 0%, color-mix(in oklch, var(--bg-canvas, #090c12) 66%, transparent) 72%)",
        }}
      />

      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: SOFTLAN_EASE }}
        className="relative z-10 w-full max-w-6xl mx-auto flex items-center justify-between gap-4"
      >
        <SoftlanBrand />
        <div
          className="hidden sm:inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-mono"
          style={{
            backgroundColor: "color-mix(in oklch, var(--bg-surface, #111622) 92%, transparent)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span className="theme-text-primary">Relatórios assinados com SHA-256</span>
        </div>
      </motion.header>

      <main className="relative z-10 w-full max-w-6xl mx-auto my-auto py-4">
        <div
          className="rounded-[26px] border p-5 sm:p-7 lg:p-9 grid lg:grid-cols-12 gap-7 lg:gap-9 items-center shadow-2xl"
          style={{
            backgroundColor: "color-mix(in oklch, var(--bg-surface, #0e131d) 95%, #090c12)",
            borderColor: "var(--border-strong, rgba(255,255,255,0.14))",
            backdropFilter: "blur(20px)",
          }}
        >
          <section className="lg:col-span-7 space-y-5">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: SOFTLAN_EASE }}
              className="space-y-2.5"
            >
              <h1 className="text-3xl sm:text-4xl xl:text-[2.85rem] font-black tracking-tight leading-[1.08] theme-text-primary">
                Relatórios mensais de TI{" "}
                <span className="block theme-accent-text">prontos em PDF.</span>
              </h1>
              <p className="theme-text-muted text-sm sm:text-[15px] leading-relaxed max-w-[54ch]">
                Reúna chamados, segurança e backups em um documento assinado e envie para seus
                clientes por Gmail ou WhatsApp em poucos cliques.
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.06, ease: SOFTLAN_EASE }}
              className="space-y-2"
            >
              {AUDIT_HIGHLIGHTS.map((item) => (
                <div
                  key={item.name}
                  data-tilt-card
                  className="p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  style={{
                    backgroundColor: "color-mix(in oklch, var(--bg-elevated, #151b28) 84%, transparent)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-start sm:items-center gap-3">
                    <div className="w-8 h-8 rounded-lg theme-pill theme-accent-text flex items-center justify-center shrink-0">
                      <item.Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold theme-text-primary">{item.name}</div>
                      <div className="text-xs theme-text-muted leading-snug">{item.detail}</div>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg theme-pill text-[11px] font-mono theme-text-primary shrink-0 self-start sm:self-center">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    {item.status}
                  </span>
                </div>
              ))}
            </motion.div>
          </section>

          <motion.section
            aria-label="Entrar no portal"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.1, ease: SOFTLAN_EASE }}
            className="lg:col-span-5 w-full"
          >
            <div
              data-tilt-card
              className="rounded-[22px] border p-6 sm:p-7 space-y-5 shadow-xl"
              style={{
                backgroundColor: "var(--bg-elevated, #141a26)",
                borderColor: "color-mix(in oklch, var(--accent) 36%, var(--border-subtle))",
              }}
            >
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 text-xs font-mono theme-accent-text font-semibold">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Acesso corporativo</span>
                </div>
                <h2 className="text-2xl font-black tracking-tight theme-text-primary">
                  Entrar no portal
                </h2>
                <p className="text-xs sm:text-sm theme-text-muted leading-relaxed">
                  Use sua conta <strong className="theme-text-primary">@softlanti.com.br</strong>{" "}
                  para gerar, agendar e acompanhar os relatórios mensais.
                </p>
              </div>

              <div className="flex justify-center py-1">
                {clientId ? (
                  <div
                    className="inline-flex items-center justify-center rounded-[6px] overflow-hidden shadow-md"
                    style={{
                      colorScheme: "light",
                      backgroundColor: isLightTheme ? "#ffffff" : "#131314",
                      lineHeight: 0,
                    }}
                  >
                    <div ref={googleBtnRef} className="min-h-[40px]" />
                  </div>
                ) : (
                  <p className="text-xs theme-text-muted text-center">
                    O acesso pelo Google ainda não foi configurado neste ambiente.
                  </p>
                )}
              </div>

              {loading && (
                <p className="text-xs font-mono theme-accent-text text-center">
                  Entrando no portal...
                </p>
              )}

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-500/15 border border-red-500/45 text-xs font-medium text-red-600 dark:text-red-300 leading-relaxed"
                >
                  {error}
                </div>
              )}

              <div
                className="pt-4 border-t flex items-center justify-between text-[11px] font-mono theme-text-muted"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <span>Domínio autorizado</span>
                <span className="theme-text-primary font-semibold">softlanti.com.br</span>
              </div>
            </div>
          </motion.section>
        </div>
      </main>

      <footer className="relative z-10 w-full max-w-6xl mx-auto pt-2 flex flex-wrap justify-between items-center gap-3 text-xs theme-text-muted font-mono">
        <span>© 2026 Softlan TI • Relatórios mensais</span>

        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => setPrivacyOpen(true)}
            className="inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] underline-offset-4 hover:underline transition cursor-pointer"
          >
            <Scale className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>Aviso de privacidade (LGPD)</span>
          </button>
          <span>Desenvolvido por Gustavo Prestes</span>
        </div>
      </footer>

      <LgpdPrivacyModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </div>
  );
}