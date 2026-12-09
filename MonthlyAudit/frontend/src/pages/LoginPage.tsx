import { useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { Activity, Lock, Sparkles } from "lucide-react";
import { HeroShaderCanvas } from "../components/HeroShaderCanvas";
import { SoftlanBrand } from "../components/SoftlanBrand";
import {
  SuperellipseTile,
  IconBitdefenderShield,
  IconProvimentoCnj,
  IconBackupVault,
} from "../components/SoftlanSystemIcons";
import { apiFetch } from "../lib/api";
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

export function LoginPage({ onSuccess }: LoginPageProps) {
  const googleBtnRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const savedTheme = (localStorage.getItem("softlan_theme") as AppTheme) || "softlan";
  const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", savedTheme);
  }, [savedTheme]);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const rotateX = useSpring(useTransform(mouseY, [-300, 300], [5, -5]), {
    stiffness: 170,
    damping: 24,
  });
  const rotateY = useSpring(useTransform(mouseX, [-300, 300], [-5, 5]), {
    stiffness: 170,
    damping: 24,
  });

  useEffect(() => {
    if (!clientId) return;

    const initGoogle = () => {
      if (!window.google || !googleBtnRef.current) return;
      googleBtnRef.current.innerHTML = "";
      const containerWidth = Math.min(Math.max(googleBtnRef.current.clientWidth || 280, 220), 340);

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
            setError(err instanceof Error ? err.message : "Acesso negado.");
          } finally {
            setLoading(false);
          }
        },
      });
        window.google.accounts.id.renderButton(googleBtnRef.current, {
      theme: ["light", "minimalism", "claymorphism", "brutalism"].includes(savedTheme)
        ? "outline"
        : "filled_black",
      size: "large",
      shape: "rectangular",
      width: containerWidth,
      text: "signin_with",
    });
    };

    const timer = setInterval(() => {
      if (window.google) {
        clearInterval(timer);
        initGoogle();
      }
    }, 200);

    return () => clearInterval(timer);
  }, [clientId, onSuccess, savedTheme]);

  const handleDevLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ user: UserProfile }>("/api/v1/auth/dev-login", {
        method: "POST",
      });
      onSuccess(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao entrar no modo local.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="relative min-h-[100svh] w-full flex flex-col justify-between px-[var(--gutter-inline)] py-7 overflow-x-clip"
      onMouseMove={(e) => {
        mouseX.set(e.clientX - window.innerWidth / 2);
        mouseY.set(e.clientY - window.innerHeight / 2);
      }}
    >
      {loading && (
        <div
          className="route-progress-bar"
          role="progressbar"
          aria-label="Validando credenciais"
        />
      )}

      <HeroShaderCanvas theme={savedTheme} isLoading={loading} />

      <motion.header
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full flex items-center justify-between"
      >
        <SoftlanBrand />

        <div className="hidden sm:flex items-center gap-2 px-3.5 py-1.5 rounded-full theme-pill text-xs font-mono tabular-nums-strict">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          TELEMETRIA &amp; AUDITORIA v2.6
        </div>
      </motion.header>

      <main className="relative z-10 w-full grid lg:grid-cols-12 gap-10 xl:gap-16 items-center my-auto py-8">
        <div className="lg:col-span-7 xl:col-span-7 space-y-6">
          <motion.div
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.7, delay: 0.08 }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full theme-pill theme-accent-text text-xs font-semibold tracking-wider uppercase"
          >
            <Activity className="w-3.5 h-3.5" />
            Governança • Provimento CNJ • Continuidade
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.16 }}
            className="text-4xl sm:text-6xl xl:text-7xl font-black tracking-tight leading-[1.02] theme-text-primary"
          >
            Auditoria técnica de{" "}
            <span className="theme-accent-text drop-shadow-[0_0_24px_var(--accent-glow)]">
              precisão executiva.
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.24 }}
            className="theme-text-muted text-base sm:text-lg max-w-2xl leading-relaxed"
          >
            Consolidação automatizada de segurança ativa, monitoramento de backups e discos,
            governança de suporte e conformidade normativa em um único dossiê executivo.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.32 }}
            className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 max-w-2xl"
          >
            {[
              {
                Icon: IconBitdefenderShield,
                tone: "emerald" as const,
                label: "Segurança Ativa",
                sub: "Proteção & Ameaças",
              },
              {
                Icon: IconProvimentoCnj,
                tone: "accent" as const,
                label: "Provimento CNJ",
                sub: "Trilha Auditável",
              },
              {
                Icon: IconBackupVault,
                tone: "sky" as const,
                label: "Continuidade",
                sub: "Backups & Discos",
              },
            ].map((item) => (
              <div key={item.label} className="squircle-card p-4 flex items-center gap-3.5">
                <SuperellipseTile size="sm" tone={item.tone}>
                  <item.Icon className="w-5 h-5" />
                </SuperellipseTile>
                <div>
                  <div className="text-xs font-bold">{item.label}</div>
                  <div className="text-[11px] theme-text-muted">{item.sub}</div>
                </div>
              </div>
            ))}
          </motion.div>
        </div>

        <motion.div
          style={{ rotateX, rotateY, transformPerspective: 1100 }}
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.85, delay: 0.2 }}
          className="lg:col-span-5 xl:col-span-5 max-w-md w-full lg:ml-auto"
        >
          <div className="squircle-card p-7 sm:p-9 relative overflow-hidden">
            {/* Halo sutil de topo */}
            <div
              className="pointer-events-none absolute -top-24 -right-24 h-48 w-48 rounded-full opacity-35 blur-3xl"
              style={{ background: "var(--accent)" }}
            />

            <div className="relative z-10">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2 text-xs font-mono theme-accent-text uppercase tracking-widest">
                  <Lock className="w-3.5 h-3.5" />
                  Acesso Corporativo
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full theme-pill text-[10px] font-mono">
                  <Sparkles className="w-3 h-3 theme-accent-text" />
                  SSO Ativo
                </span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-black tracking-tight mb-2">
                Portal de Auditoria
              </h2>
              <p className="text-xs sm:text-sm theme-text-muted mb-7 leading-relaxed">
                Autentique-se com sua conta institucional{" "}
                <span className="font-semibold theme-text-primary">@softlanti.com.br</span> para
                acessar o estúdio executivo.
              </p>

              <div className="space-y-4">
                {clientId && (
                  <div className="w-full flex flex-col items-center justify-center p-2.5 rounded-2xl theme-pill">
                    <div
                      ref={googleBtnRef}
                      className="w-full min-h-[44px] flex items-center justify-center overflow-hidden rounded-xl"
                    />
                  </div>
                )}

                {clientId && (
                  <div className="flex items-center gap-3 text-[10px] font-mono uppercase tracking-widest theme-text-muted">
                    <span className="h-px flex-1 bg-current opacity-15" />
                    <span>ou ambiente local</span>
                    <span className="h-px flex-1 bg-current opacity-15" />
                  </div>
                )}

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleDevLogin}
                  className="w-full ui-btn theme-accent-bg"
                >
                  {loading
                    ? "Sincronizando telemetria..."
                    : "Entrar no Ambiente Local (Modo Teste)"}
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mt-4 p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-xs text-red-400"
                >
                  {error}
                </div>
              )}

              <div
                className="mt-7 pt-4 border-t flex items-center justify-between text-[11px] theme-text-muted font-mono"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <span>OAuth 2.0 • TLS 1.3</span>
                <span>© 2026 Gustavo Prestes</span>
              </div>
            </div>
          </div>
        </motion.div>
      </main>

      <footer
        className="relative z-10 w-full pt-4 border-t flex flex-wrap justify-between items-center gap-2 text-xs theme-text-muted font-mono"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <span>© 2026 Gustavo Prestes • Todos os direitos reservados.</span>
        <span>Desenvolvido e mantido por Gustavo Prestes</span>
      </footer>
    </div>
  );
}