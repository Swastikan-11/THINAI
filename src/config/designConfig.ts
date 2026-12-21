// THINAI Visual Redesign Configuration (Direction A: Earth & Paddy)
// newDesign is now the active default design across THINAI.

export type DesignThemeId = "earth" | "bold" | "notebook";

export const DEFAULT_DESIGN_THEME: DesignThemeId = "earth";

export function isNewDesignEnabled(): boolean {
  return true;
}

export function getActiveDesignTheme(): DesignThemeId {
  if (typeof window === "undefined") return DEFAULT_DESIGN_THEME;
  try {
    const saved = window.localStorage.getItem("thinai_design_theme");
    if (saved === "earth" || saved === "bold" || saved === "notebook") {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_DESIGN_THEME;
}
