export interface FxPreferences {
  backgroundShader: boolean;
  customCursor: boolean;
  cursorSpotlight: boolean;
  tiltCards: boolean;
  smoothScroll: boolean;
  compactDensity: boolean;
}

const STORAGE_KEY = "softlan_fx_prefs_v1";
const CHANGE_EVENT = "softlan:fx-prefs-change";

export const DEFAULT_FX_PREFERENCES: FxPreferences = {
  backgroundShader: true,
  customCursor: true,
  cursorSpotlight: true,
  tiltCards: true,
  smoothScroll: true,
  compactDensity: true,
};

export function loadFxPreferences(): FxPreferences {
  if (typeof window === "undefined") return DEFAULT_FX_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const legacyBgOff = window.localStorage.getItem("softlan_interactive_bg") === "off";
      return {
        ...DEFAULT_FX_PREFERENCES,
        backgroundShader: !legacyBgOff,
      };
    }
    const parsed = JSON.parse(raw) as Partial<FxPreferences>;
    return { ...DEFAULT_FX_PREFERENCES, ...parsed };
  } catch {
    return DEFAULT_FX_PREFERENCES;
  }
}

export function saveFxPreferences(next: FxPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.localStorage.setItem(
      "softlan_interactive_bg",
      next.backgroundShader ? "on" : "off"
    );
    window.dispatchEvent(new CustomEvent<FxPreferences>(CHANGE_EVENT, { detail: next }));
  } catch {
    // Ignora falha de quota em modo privado
  }
}

export function subscribeFxPreferences(
  listener: (prefs: FxPreferences) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (event: Event) => {
    const custom = event as CustomEvent<FxPreferences>;
    listener(custom.detail ?? loadFxPreferences());
  };
  window.addEventListener(CHANGE_EVENT, handler);
  return () => window.removeEventListener(CHANGE_EVENT, handler);
}