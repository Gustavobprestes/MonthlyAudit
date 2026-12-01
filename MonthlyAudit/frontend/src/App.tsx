// frontend/src/App.tsx
import { useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { HeroShaderCanvas } from "./components/HeroShaderCanvas";
import { apiFetch } from "./lib/api";
import { useSmoothScroll } from "./hooks/useSmoothScroll";
import type { AppTheme, UserProfile } from "./types/audit";

const PAGE_EASE = [0.16, 1, 0.3, 1] as const;

export function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [checking, setChecking] = useState(true);
  const [transitioning, setTransitioning] = useState(false);

  const savedTheme = (localStorage.getItem("softlan_theme") as AppTheme) || "softlan";

  useSmoothScroll(!checking && Boolean(user));

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", savedTheme);
  }, [savedTheme]);

  useEffect(() => {
    apiFetch<{ user: UserProfile }>("/api/v1/auth/me")
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, []);

  const handleLogout = async () => {
    setTransitioning(true);
    try {
      await apiFetch("/api/v1/auth/logout", { method: "POST" });
      setUser(null);
    } finally {
      setTransitioning(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      {(checking || transitioning) && (
        <div
          className="route-progress-bar"
          role="progressbar"
          aria-label="Carregando ambiente Softlan TI"
        />
      )}

      <div className="min-h-[100svh] w-full">
        <AnimatePresence mode="wait">
          {checking ? (
            <motion.div
              key="boot-loader"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 0.985 }}
              transition={{ duration: 0.35, ease: PAGE_EASE }}
              className="relative min-h-[100svh] w-full flex flex-col items-center justify-center gap-5 px-6"
            >
              <HeroShaderCanvas theme={savedTheme} isLoading={true} />

              <div className="relative z-10 squircle-card px-8 py-7 flex flex-col items-center gap-4">
                <div className="relative flex items-center justify-center">
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
                    className="h-12 w-12 rounded-full border-2 border-[var(--border-subtle)] border-t-[var(--accent)]"
                  />
                  <div className="absolute h-2.5 w-2.5 rounded-full bg-[var(--accent)] shadow-[0_0_18px_var(--accent-glow)]" />
                </div>

                <div className="flex flex-col items-center gap-1 text-center">
                  <span className="font-brand text-xs tracking-[0.22em] text-[var(--text-primary)]">
                    SOFTLAN TI
                  </span>
                  <span className="font-mono text-[11px] uppercase tracking-widest text-[var(--text-secondary)]">
                    Inicializando telemetria...
                  </span>
                </div>
              </div>
            </motion.div>
          ) : !user ? (
            <motion.div
              key="login-view"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.38, ease: PAGE_EASE }}
              className="w-full min-h-[100svh]"
            >
              <LoginPage onSuccess={setUser} />
            </motion.div>
          ) : (
            <motion.div
              key="dashboard-view"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.4, ease: PAGE_EASE }}
              className="w-full min-h-[100svh]"
            >
              <DashboardPage user={user} onLogout={handleLogout} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

export default App;