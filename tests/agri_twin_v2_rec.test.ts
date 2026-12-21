import { describe, it, expect, beforeEach, vi } from "vitest";
import { createSamplePaddyFarmV2 } from "../src/services/agriTwinGeometry";
import { optimizeStrategiesV2 } from "../src/services/agriTwinSimV2";
import {
  buildStructuredRecommendationV2,
  saveOfflineReminderV2,
  getOfflineRemindersV2,
} from "../src/services/agriTwinRecommendationV2";
import { hasChemicalProductOrDose } from "../src/services/chemicalSafetyGuard";

describe("Agri Twin v2 Phase 5: Template Recommendations, Guard & Offline Reminders", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => void store.clear(),
    });
  });

  it("populates all 6 structured fields with provenance, ASSUMED notice, and officer referral when Low confidence", () => {
    const farm = createSamplePaddyFarmV2("farmer-1", "uid-1");
    const opt = optimizeStrategiesV2(farm, { waterBudgetMm: 60, nScenarios: 1000, seed: 42 });
    const rec = buildStructuredRecommendationV2({ farm, opt, areaUnit: "acre" });

    expect(rec.what.length).toBeGreaterThan(10);
    expect(rec.why.length).toBeGreaterThan(10);
    expect(rec.when.length).toBeGreaterThan(5);
    expect(rec.confidence).toBe("Low");
    expect(rec.officerReferralNote?.toLowerCase()).toContain("extension officer");
    expect(rec.riskIfNotDone).toContain("MODEL ESTIMATE");
    expect(rec.expectedBenefit).toContain("MODEL ESTIMATE");
    expect(rec.assumedParametersNotice).toContain("ASSUMED parameters");
    expect(rec.whyThisPlan.length).toBeGreaterThanOrEqual(3);

    // Zero chemical product names or doses anywhere
    expect(hasChemicalProductOrDose(rec.shareText)).toBe(false);
  });

  it("persists offline reminders locally", () => {
    saveOfflineReminderV2("farm-1", "Check paddy bund level", "2026-12-22 07:00");
    const list = getOfflineRemindersV2();
    expect(list.length).toBe(1);
    expect(list[0].channel).toBe("local_storage_offline");
  });
});
