import type { AppLanguage } from "./i18n";

export type AreaUnit = "acre" | "cent" | "hectare";

const UNIT_KEY = "thinai_area_unit_v1";
const PROFILES_KEY = "thinai_shared_profiles_v1";
const ACTIVE_PROFILE_KEY = "thinai_active_shared_profile_v1";
const GUIDED_SCAN_KEY = "thinai_first_scan_guided_v1";

export function getAreaUnit(): AreaUnit {
  try {
    const v = localStorage.getItem(UNIT_KEY);
    if (v === "acre" || v === "cent" || v === "hectare") return v;
  } catch {}
  return "acre";
}

export function setAreaUnit(unit: AreaUnit): void {
  try {
    localStorage.setItem(UNIT_KEY, unit);
  } catch {}
}

export function formatAreaFromAcres(acres: number, unit: AreaUnit = getAreaUnit(), isTa = false): string {
  const safe = Number.isFinite(acres) && acres >= 0 ? acres : 0;
  if (unit === "cent") {
    const cents = Math.round(safe * 100);
    return `${cents} ${isTa ? "சென்ட்" : "cents"}`;
  }
  if (unit === "hectare") {
    const ha = (safe * 0.404686).toFixed(2);
    return `${ha} ${isTa ? "ஹெக்டேர்" : "ha"}`;
  }
  return `${Number(safe.toFixed(2))} ${isTa ? "ஏக்கர்" : "acres"}`;
}

export interface FarmerSharePayload {
  title: string;
  summary: string;
  source: string;
  date: string;
}

export function buildFarmerShareText(payload: FarmerSharePayload): string {
  return `${payload.title}\n\n${payload.summary}\n\nSource: ${payload.source}\nDate: ${payload.date}`;
}

export async function shareFarmerSummary(
  payload: FarmerSharePayload
): Promise<"shared" | "copied" | "unsupported"> {
  const text = buildFarmerShareText(payload);
  try {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      await navigator.share({ title: payload.title, text });
      return "shared";
    }
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return "copied";
    }
  } catch {
    return "unsupported";
  }
  return "unsupported";
}

export interface SharedFarmerProfile {
  id: string;
  name: string;
  primaryCrop: string;
  language: AppLanguage;
}

export function getSharedProfiles(): SharedFarmerProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return [
    { id: "farmer-1", name: "Murugan", primaryCrop: "Paddy (Rice)", language: "Tamil" },
    { id: "farmer-2", name: "Lakshmi", primaryCrop: "Tomato", language: "Tamil" },
  ];
}

export function saveSharedProfile(profile: SharedFarmerProfile): SharedFarmerProfile[] {
  const list = getSharedProfiles().filter((p) => p.id !== profile.id);
  const next = [profile, ...list].slice(0, 6);
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(next));
    localStorage.setItem(ACTIVE_PROFILE_KEY, profile.id);
  } catch {}
  return next;
}

export function getActiveSharedProfileId(): string {
  try {
    return localStorage.getItem(ACTIVE_PROFILE_KEY) || "farmer-1";
  } catch {
    return "farmer-1";
  }
}

export function setActiveSharedProfileId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_PROFILE_KEY, id);
  } catch {}
}

export function hasSeenGuidedFirstScan(): boolean {
  try {
    return localStorage.getItem(GUIDED_SCAN_KEY) === "1";
  } catch {
    return false;
  }
}

export function markGuidedFirstScanDone(): void {
  try {
    localStorage.setItem(GUIDED_SCAN_KEY, "1");
  } catch {}
}
