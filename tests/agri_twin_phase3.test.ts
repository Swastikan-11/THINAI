import "fake-indexeddb/auto";
import { describe, it, expect } from "vitest";
import {
  stepPaddyPondedBalance,
  tubeCmToMoisture,
  PADDY_PONDING,
} from "../src/services/agriTwinMcEngine";
import {
  buildLocalSeededFarm,
  localOptimize,
  applyKalmanSpatialReading,
  saveAgriTwinRunToDexie,
} from "../src/services/agriTwinService";
import { db } from "../src/services/db";

describe("Agri Twin Phase 3: Paddy Ponded Balance, AWD, Kalman & Dexie Cache", () => {
  it("clamps paddy bund overflow at maxBundHeightMm and keeps stress 0 when ponded", () => {
    const res = stepPaddyPondedBalance(90, 40, 20, 4, "Clay Loam");
    expect(res.hNext).toBe(PADDY_PONDING.maxBundHeightMm);
    expect(res.stress).toBe(0);
    expect(res.etC).toBeCloseTo(1.15 * 4, 3);
  });

  it("escalates stress when paddy water table drops below -150 mm Safe AWD threshold", () => {
    const safeAwd = stepPaddyPondedBalance(-100, 0, 0, 5, "Clay Loam");
    const dryStress = stepPaddyPondedBalance(-190, 0, 0, 5, "Clay Loam");
    expect(safeAwd.stress).toBeGreaterThanOrEqual(0);
    expect(safeAwd.stress).toBeLessThanOrEqual(0.12);
    expect(dryStress.stress).toBeGreaterThan(0.12);
  });

  it("converts AWD field water tube cm below surface monotonically to volumetric moisture", () => {
    const ponded = tubeCmToMoisture(0, "Clay Loam");
    const safe15 = tubeCmToMoisture(15, "Clay Loam");
    const severe25 = tubeCmToMoisture(25, "Clay Loam");
    expect(ponded).toBeCloseTo(0.36, 4);
    expect(safe15).toBeLessThan(ponded);
    expect(severe25).toBeLessThan(safe15);
    expect(severe25).toBeCloseTo(0.18, 4);
  });

  it("includes AWD (Safe 15 cm Tube) [UNVERIFIED] in localOptimize candidates", () => {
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
    const awd = opt.candidates.find((c) => c.name.includes("AWD"));
    expect(awd).toBeDefined();
    expect(awd?.name).toContain("[UNVERIFIED]");
  });

  it("propagates Kalman reading to target and nearest neighbors with unit and timestamp", () => {
    const farm = buildLocalSeededFarm();
    const targetId = farm.zones[0].zone_id;
    const res = applyKalmanSpatialReading(farm.zones, targetId, 15, "cm below surface");

    expect(res.zonesAffected).toBeGreaterThan(1);
    expect(res.readingRecord.zoneId).toBe(targetId);
    expect(res.readingRecord.unit).toBe("cm below surface");
    expect(res.readingRecord.value).toBe(15);
    expect(res.readingRecord.timestamp).toBeTruthy();
    expect(Math.abs(res.forecastDeltaPct)).toBeGreaterThan(0);

    const updatedTarget = res.updatedZones.find((z) => z.zone_id === targetId);
    expect(updatedTarget?.provenance).toBe("MEASURED BY YOU");
  });

  it("persists Agri Twin runs to Dexie agriTwinRuns v5 and queues Firestore sync", async () => {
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

    const runId = await saveAgriTwinRunToDexie({
      farmId: farm.farm_id,
      scenarioInputs: { horizon_days: 7, water_budget_mm: 60 },
      userReadings: [
        {
          zoneId: farm.zones[0].zone_id,
          value: 12,
          unit: "cm below surface",
          timestamp: new Date().toISOString(),
        },
      ],
      optResult: opt,
    });

    const saved = await db.agriTwinRuns.get(runId);
    expect(saved).toBeDefined();
    expect(saved?.farmId).toBe(farm.farm_id);
    expect(saved?.bestIntervention).toBe(opt.best_intervention.name);

    const allQueued = await db.syncQueue.toArray();
    const queued = allQueued.find((q) => q.clientId === runId);
    expect(queued).toBeDefined();
    expect(queued?.entity).toBe("agri_twin_run");
  });
});
