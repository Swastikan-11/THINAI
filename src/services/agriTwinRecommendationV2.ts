import { guardChemicalAdvice } from "./chemicalSafetyGuard";
import { formatAreaFromAcres, AreaUnit } from "./farmerUXService";
import type { AgriTwinFarmV2 } from "./agriTwinGeometry";
import type { OptimizeResultV2 } from "./agriTwinSimV2";

export interface StructuredRecommendationV2 {
  what: string;
  why: string;
  when: string;
  confidence: "Low" | "Medium" | "High";
  confidenceReason: string;
  riskIfNotDone: string;
  expectedBenefit: string;
  assumedParametersNotice: string;
  officerReferralNote: string | null;
  whyThisPlan: string[];
  shareText: string;
  generatedAt: string;
}

function roundInr100(n: number): string {
  const rounded = Math.round((Number.isFinite(n) ? n : 0) / 100) * 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(rounded);
}

function guard(text: string): string {
  return guardChemicalAdvice(text);
}

/**
 * Pure template-based recommendation builder (never a generative model).
 * Every field passes through the central chemical safety guard.
 */
export function buildStructuredRecommendationV2(params: {
  farm: AgriTwinFarmV2;
  opt: OptimizeResultV2;
  areaUnit?: AreaUnit;
  forecastDateIso?: string;
  forecastSourceLabel?: string;
  isTa?: boolean;
}): StructuredRecommendationV2 {
  const { farm, opt, isTa = false } = params;
  const best = opt.best;
  const delayed = opt.candidates.find((c) => c.scenarioId === "delayed") || opt.candidates[opt.candidates.length - 1];
  const baseDate = params.forecastDateIso ? new Date(params.forecastDateIso) : new Date();
  const validStart = isNaN(baseDate.getTime()) ? new Date() : baseDate;
  const endDate = new Date(validStart.getTime() + 6 * 24 * 60 * 60 * 1000);
  const startStr = validStart.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const endStr = endDate.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const areaText = formatAreaFromAcres(farm.areaAcres, params.areaUnit, isTa);
  const forecastSrc = params.forecastSourceLabel || "Default sample weather (offline)";
  const farmSrc = farm.isSample ? "SAMPLE" : "MEASURED";

  const confidence: "Low" | "Medium" | "High" = farm.isSample
    ? "Low"
    : farm.gpsConsent && farm.zones.every((z) => z.soilProvenance === "MEASURED")
    ? "Medium"
    : "Low";

  const confidenceReason = farm.isSample
    ? "Using SAMPLE demo farm and ASSUMED soil/crop parameters (not validated on your field)."
    : confidence === "Medium"
    ? "Uses farmer-entered farm dimensions and soil types, but model parameters remain ASSUMED."
    : "Missing field water-tube/soil measurements; model parameters are ASSUMED.";

  const benefitLossDelta = Math.max(0, delayed.cvarLossInrHa - best.cvarLossInrHa);
  const officerReferralNote =
    confidence === "Low"
      ? "Confidence is Low — please ask your extension officer (or call Kisan Helpline: 1800-180-1551) before changing irrigation."
      : null;

  const what = guard(
    `Follow "${best.scenarioName}" across ${farm.zones.length} zones (${areaText}) using about ${best.waterUsedMm.toFixed(1)} mm total water (within ${opt.waterBudgetMm} mm budget).`
  );
  const why = guard(
    `Balances farm water budget (${opt.waterBudgetMm} mm, ${farmSrc}) against forecast ET0/rain (${forecastSrc}) and tail stress risk (MODEL ESTIMATE, N=${opt.nScenarios}, seed=${opt.seed}).`
  );
  const when = guard(`${startStr} – ${endStr} (7-day window from forecast start).`);
  const riskIfNotDone = guard(
    `Delaying irrigation could raise bad-year loss (1 in 10) to ${roundInr100(delayed.cvarLossInrHa)}/ha with ~${delayed.stressDaysMean.toFixed(1)} stress days (MODEL ESTIMATE).`
  );
  const expectedBenefit = guard(
    `MODEL ESTIMATE: saves ${Math.max(0, opt.waterSavedVsBaselineMm).toFixed(1)} mm water vs fixed baseline and lowers bad-year loss by ${roundInr100(benefitLossDelta)}/ha vs delaying 2 days.`
  );
  const assumedParametersNotice =
    "ASSUMED parameters: FAO-56 stage Kc, puddled percolation rates, bund height (100 mm), and crop value benchmark (₹65,000/ha). NOT VALIDATED against field data.";

  const whyThisPlan = [
    guard(`Water budget limit: ${opt.waterBudgetMm} mm excluded over-budget plans (${opt.candidates.filter((c) => c.overBudget).map((c) => c.scenarioName).join(", ") || "none"}).`),
    guard(`Objective score: E[L] + ${opt.lambdaCvar}×CVaR + ${opt.muWater}×Water ranked "${best.scenarioName}" lowest among feasible plans.`),
    guard(`Heterogeneous soils across ${farm.zones.length} zones weight higher-percolation zones to avoid dry-out.`),
    guard(`No chemical, pesticide, or fertiliser doses are included while remedies remain UNVERIFIED.`),
  ];

  const shareText = [
    `THINAI Agri Twin Plan — ${farm.name} (${farmSrc})`,
    `WHAT: ${what}`,
    `WHY: ${why}`,
    `WHEN: ${when}`,
    `CONFIDENCE: ${confidence} — ${confidenceReason}`,
    `RISK IF NOT DONE: ${riskIfNotDone}`,
    `EXPECTED BENEFIT: ${expectedBenefit}`,
    officerReferralNote ? `NOTE: ${officerReferralNote}` : "",
    assumedParametersNotice,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    what,
    why,
    when,
    confidence,
    confidenceReason,
    riskIfNotDone,
    expectedBenefit,
    assumedParametersNotice,
    officerReferralNote,
    whyThisPlan,
    shareText,
    generatedAt: new Date().toISOString(),
  };
}

const REMINDERS_V2_KEY = "thinai_twin_reminders_v2";

export interface OfflineReminderV2 {
  id: string;
  farmId: string;
  title: string;
  scheduledFor: string;
  createdAt: string;
  channel: "local_storage_offline";
}

export function saveOfflineReminderV2(farmId: string, title: string, scheduledFor: string): OfflineReminderV2 {
  const item: OfflineReminderV2 = {
    id: `rem-${Date.now()}`,
    farmId,
    title: guard(title),
    scheduledFor,
    createdAt: new Date().toISOString(),
    channel: "local_storage_offline",
  };
  try {
    const raw = localStorage.getItem(REMINDERS_V2_KEY);
    const list: OfflineReminderV2[] = raw ? JSON.parse(raw) : [];
    localStorage.setItem(REMINDERS_V2_KEY, JSON.stringify([item, ...list].slice(0, 20)));
  } catch {}
  return item;
}

export function getOfflineRemindersV2(): OfflineReminderV2[] {
  try {
    const raw = localStorage.getItem(REMINDERS_V2_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function shareRecommendationV2(rec: StructuredRecommendationV2): Promise<"shared" | "copied" | "unsupported"> {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      await navigator.share({ title: "THINAI Agri Twin Plan", text: rec.shareText });
      return "shared";
    }
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(rec.shareText);
      return "copied";
    }
  } catch {
    return "unsupported";
  }
  return "unsupported";
}
