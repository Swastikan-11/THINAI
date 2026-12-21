// THINAI Visual Redesign Feature Flag (Phase 3)
// Default: OFF (false) until approved by the user.
// Preview via URL param (?newDesign=1) or localStorage key "thinai_new_design" = "true".

export type DesignThemeId = "earth" | "bold" | "notebook";

export const DEFAULT_DESIGN_THEME: DesignThemeId = "earth";

export function isNewDesignEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("newDesign") === "1" || params.get("newDesign") === "true") {
      return true;
    }
    if (params.get("newDesign") === "0" || params.get("newDesign") === "false") {
      return false;
    }
    return window.localStorage.getItem("thinai_new_design") === "true";
  } catch {
    return false;
  }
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
