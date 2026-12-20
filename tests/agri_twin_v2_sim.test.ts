import { describe, it, expect } from "vitest";
import { createSamplePaddyFarmV2 } from "../src/services/agriTwinGeometry";
import {
  stepPaddyDayV2,
  stepDryCropDayV2,
  buildPresetScenarioV2,
  runMonteCarloV2,
  optimizeStrategiesV2,
  computeIllustrativeNutrientIndex,
} from "../src/services/agriTwinSimV2";

describe("Agri Twin v2 Phase 3: Mechanistic Water Balance, Seeded MC & Optimizer", () => {
  const farm = createSamplePaddyFarmV2("farmer-1", "uid-1");

  it("holds exact daily mass balance for paddy (ponded depth) and dry crops (root-zone)", () => {
    const pDry = stepPaddyDayV2(0, 10, 0, 0, 6.0, "Sandy Loam", "Tillering");
    expect(pDry.massBalanceErrorMm).toBeLessThan(1e-6);

    const pFlood = stepPaddyDayV2(0, 80, 75, 30, 3.0, "Clay Loam", "Flowering");
    expect(pFlood.overflowMm).toBeGreaterThan(0);
    expect(pFlood.massBalanceErrorMm).toBeLessThan(1e-6);

    const dDry = stepDryCropDayV2(0, 0.25, 0, 0, 5.5, "Clay Loam", "Flowering");
    expect(dDry.massBalanceErrorMm).toBeLessThan(1e-6);

    const dStorm = stepDryCropDayV2(0, 0.34, 65, 20, 3.0, "Clay Loam", "Flowering");
    expect(dStorm.runoffMm).toBeGreaterThan(0);
    expect(dStorm.massBalanceErrorMm).toBeLessThan(1e-6);
  });

  it("produces reproducible numbers for the same seed with N>=1000 and standard errors", () => {
    const scen = buildPresetScenarioV2("normal", 7);
    const r1 = runMonteCarloV2(farm, scen, 1000, 0.9, 42);
    const r2 = runMonteCarloV2(farm, scen, 1000, 0.9, 42);
    expect(r1.nScenarios).toBe(1000);
    expect(r1.expectedLossInrHa).toBe(r2.expectedLossInrHa);
    expect(r1.cvarLossInrHa).toBe(r2.cvarLossInrHa);
    expect(r1.expectedLossSe).toBeGreaterThan(0);
    expect(r1.cvarSe).toBeGreaterThan(0);
    expect(r1.failureProbSe).toBeGreaterThanOrEqual(0);
    expect(r1.massBalanceErrorMaxMm).toBeLessThan(1e-6);
  });

  it("recommended plan minimises objective among feasible plans and retains over-budget plans", () => {
    const opt = optimizeStrategiesV2(farm, {
      horizonDays: 7,
      waterBudgetMm: 60,
      lambdaCvar: 0.5,
      muWater: 15,
      alpha: 0.9,
      nScenarios: 1000,
      seed: 42,
    });
    const feasible = opt.candidates.filter((c) => !c.overBudget);
    const overBudget = opt.candidates.filter((c) => c.overBudget);
    expect(feasible.length).toBeGreaterThan(0);
    expect(overBudget.length).toBeGreaterThan(0);
    expect(opt.best.overBudget).toBe(false);
    const minObj = Math.min(...feasible.map((c) => c.objectiveScore));
    expect(opt.best.objectiveScore).toBeCloseTo(minObj, 2);

    for (const c of opt.candidates) {
      expect(c.cvarLossInrHa).toBeGreaterThanOrEqual(c.expectedLossInrHa);
    }

    // D2/D7: Risk-Aware (CVaR) and Expected-Value Only must produce distinct allocations/outcomes
    const ev = opt.candidates.find((c) => c.scenarioId === "ev-only")!;
    const ra = opt.candidates.find((c) => c.scenarioId === "risk-aware-cvar")!;
    expect(ev).toBeDefined();
    expect(ra).toBeDefined();
    expect(ra.zoneIrrigationPlan).not.toEqual(ev.zoneIrrigationPlan);
  });

  it("more irrigation water never raises failure probability, all else equal", () => {
    let prevFail = 1.0;
    for (const mm of [0, 10, 20, 30, 45]) {
      const scen = {
        ...buildPresetScenarioV2("drought", 7),
        irrigationMmPerEvent: mm,
        irrigationIntervalDays: 2,
      };
      const res = runMonteCarloV2(farm, scen, 1000, 0.9, 42);
      expect(res.failureProb).toBeLessThanOrEqual(prevFail + 1e-9);
      prevFail = res.failureProb;
    }
  });

  it("fertiliser what-if emits only an ILLUSTRATIVE relative index with no dose", () => {
    const out = computeIllustrativeNutrientIndex(70);
    expect(out.label).toBe("ILLUSTRATIVE");
    expect(out.relativeIndex).toBe(70);
    expect(out.note).not.toMatch(/\bkg\b|\bg\/L\b|\bml\b|\burea\b/i);
  });
});
