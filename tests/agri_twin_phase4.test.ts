import "fake-indexeddb/auto";
import { describe, it, expect } from "vitest";
import {
  buildLocalSeededFarm,
  localOptimize,
  computeValueOfInformationZone,
  PredictResponse,
} from "../src/services/agriTwinService";
import { buildWhyThisPlanExplainer } from "../src/services/agriTwinTemplates";
import {
  scheduleIrrigationReminder,
  shareScenarioWithOfficer,
} from "../src/services/agriTwinReminders";
import { db } from "../src/services/db";

describe("Agri Twin Phase 4: Explainer, VoI, Reminders & Consented Share", () => {
  const farm = buildLocalSeededFarm();
  const opt = localOptimize(farm.zones, {
    horizon_days: 7,
    water_budget_mm: 60,
    lambda_cvar: 0.5,
    mu_water: 15,
    alpha: 0.9,
    rainfall_multiplier: 1.0,
    n_monte_carlo: 1000,
    seed: 42,
  });

  it("builds deterministic template-based Why this plan explainer in English and Tamil", () => {
    const en = buildWhyThisPlanExplainer(opt.best_intervention, opt, farm.zones, 60, "English");
    const ta = buildWhyThisPlanExplainer(opt.best_intervention, opt, farm.zones, 60, "Tamil");

    expect(en.title).toBe("Why this plan?");
    expect(en.summary).toContain(opt.best_intervention.name);
    expect(en.bullets.length).toBeGreaterThanOrEqual(4);

    expect(ta.title).toBe("ஏன் இந்த திட்டம்?");
    expect(ta.summary).toContain(opt.best_intervention.name);
    expect(ta.bullets.length).toBeGreaterThanOrEqual(4);
  });

  it("identifies highest Value-of-Information zone to measure next", () => {
    const pred: PredictResponse = {
      horizon_days: 3,
      model_metrics: {
        physics_rmse: 0.0056,
        hybrid_rmse: 0.0052,
        empirical_coverage: 0.87,
        is_simulated: true,
      },
      predictions: farm.zones.map((z, idx) => ({
        zone_id: z.zone_id,
        physics_moisture: z.moisture,
        hybrid_moisture: z.moisture,
        interval_lower: z.moisture - (idx === 2 ? 0.06 : 0.02),
        interval_upper: z.moisture + (idx === 2 ? 0.06 : 0.02),
        stress_index: z.stress_index,
      })),
    };
    const voi = computeValueOfInformationZone(farm.zones, pred);

    expect(voi).not.toBeNull();
    expect(voi?.zoneId).toBeTruthy();
    expect(voi?.intervalWidthPct).toBeGreaterThan(0);
    expect(voi?.reason).toContain("Measure");
  });

  it("schedules an offline irrigation reminder with web fallback", async () => {
    const rem = await scheduleIrrigationReminder({
      strategyName: opt.best_intervention.name,
      waterMm: opt.best_intervention.water_used_mm,
      delayDays: 1,
      language: "English",
    });

    expect(rem.title).toBe("THINAI Irrigation Reminder");
    expect(rem.body).toContain(opt.best_intervention.name);
    expect(rem.channel).toBe("web-offline-schedule");
  });

  it("blocks officer share without explicit consent and queues when consent is granted", async () => {
    await expect(
      shareScenarioWithOfficer({
        consentGranted: false,
        farmId: farm.farm_id,
        scenarioName: "canal-release",
        optResult: opt,
      })
    ).rejects.toThrow(/consent/i);

    const payload = await shareScenarioWithOfficer({
      consentGranted: true,
      farmId: farm.farm_id,
      scenarioName: "canal-release",
      optResult: opt,
    });

    expect(payload.consentGranted).toBe(true);
    expect(payload.recommendedPlan).toBe(opt.best_intervention.name);

    const allQueued = await db.syncQueue.toArray();
    const queued = allQueued.find((q) => q.clientId === payload.shareId);
    expect(queued).toBeDefined();
    expect(queued?.entity).toBe("agri_twin_run");
  });
});
