import { describe, it, expect, vi } from "vitest";
import {
  buildLocalSeededFarm,
  localOptimize,
  agriTwinClient,
  buildOptimizeRequestPayload,
} from "../src/services/agriTwinService";
import { runMonteCarloRisk, createSeededRng } from "../src/services/agriTwinMcEngine";
import { resolveSelectedStrategy } from "../src/app/components/AgriTwinScreen";

describe("Agri Twin Phase 1 Mathematical & Safety Invariants", () => {
  const farm = buildLocalSeededFarm();

  it("recommended plan minimizes the stated objective among FEASIBLE plans", () => {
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

    const feasible = opt.candidates.filter((c) => !c.over_budget);
    expect(feasible.length).toBeGreaterThan(0);
    const minFeasibleObj = Math.min(...feasible.map((c) => c.objective_score));
    expect(opt.best_intervention.over_budget).toBe(false);
    expect(opt.best_intervention.objective_score).toBeCloseTo(minFeasibleObj, 2);
  });

  it("keeps infeasible plans in candidates marked over_budget=true instead of silently dropping them", () => {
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

    const baseline = opt.candidates.find((c) => c.name === "Baseline Fixed Schedule");
    const deficit = opt.candidates.find((c) => c.name === "Deficit Irrigation (20% Cut)");
    expect(baseline).toBeDefined();
    expect(deficit).toBeDefined();
    expect(baseline?.water_used_mm).toBeGreaterThan(60);
    expect(baseline?.over_budget).toBe(true);
    expect(deficit?.water_used_mm).toBeGreaterThan(60);
    expect(deficit?.over_budget).toBe(true);
  });

  it("satisfies CVaR >= E[L] for every candidate plan across random parameter trials", () => {
    const rng = createSeededRng(123);
    for (let trial = 0; trial < 5; trial++) {
      const budget = 40 + Math.floor(rng() * 50);
      const lambda = Number((rng() * 1.5).toFixed(2));
      const mu = Math.floor(rng() * 30);
      const opt = localOptimize(farm.zones, {
        horizon_days: 7,
        water_budget_mm: budget,
        lambda_cvar: lambda,
        mu_water: mu,
        alpha: 0.9,
        rainfall_multiplier: 0.7 + rng() * 0.6,
        n_monte_carlo: 1000,
        seed: 42 + trial,
      });

      for (const c of opt.candidates) {
        expect(c.cvar_loss_inr_ha).toBeGreaterThanOrEqual(c.expected_loss_inr_ha);
      }
    }
  }, 15000);

  it("more irrigation water never increases the failure rate, all else equal", () => {
    const volumes = [0, 10, 20, 30, 40, 50, 60];
    let prevFail = 1.0;
    for (const vol of volumes) {
      const r = runMonteCarloRisk(
        farm.zones,
        {
          name: `vol-${vol}`,
          horizon_days: 7,
          irrigation_delay_days: 0,
          irrigation_mm_per_event: vol,
          irrigation_interval_days: 3,
          rainfall_multiplier: 0.8,
          fertilizer_n_kg_ha: 0,
        },
        1000,
        0.9,
        42
      );
      expect(r.crop_failure_prob).toBeLessThanOrEqual(prevFail + 1e-9);
      prevFail = r.crop_failure_prob;
    }
  });

  it("a plan optimized for CVaR (lambda>0, mu=0) is never worse on CVaR than EV-only (lambda=0, mu=0)", () => {
    const opt = localOptimize(farm.zones, {
      horizon_days: 7,
      water_budget_mm: 60,
      lambda_cvar: 1.0,
      mu_water: 0,
      alpha: 0.9,
      rainfall_multiplier: 1.0,
      n_monte_carlo: 1000,
      seed: 42,
    });

    const riskAware = opt.candidates.find((c) => c.name === "Risk-Aware Zone Allocation (CVaR)");
    const evOnly = opt.candidates.find((c) => c.name === "Expected-Value Only Allocation");
    expect(riskAware).toBeDefined();
    expect(evOnly).toBeDefined();
    expect(riskAware!.cvar_loss_inr_ha).toBeLessThanOrEqual(evOnly!.cvar_loss_inr_ha + 1e-6);
  });

  it("same seed reproduces identical Monte Carlo numbers and standard errors", () => {
    const scen = {
      name: "seed-check",
      horizon_days: 7,
      irrigation_delay_days: 2,
      irrigation_mm_per_event: 28,
      irrigation_interval_days: 3,
      rainfall_multiplier: 1.0,
      fertilizer_n_kg_ha: 0,
    };
    const r1 = runMonteCarloRisk(farm.zones, scen, 1000, 0.9, 99);
    const r2 = runMonteCarloRisk(farm.zones, scen, 1000, 0.9, 99);
    expect(r1.n_monte_carlo).toBe(1000);
    expect(r1.expected_loss_inr_ha).toBe(r2.expected_loss_inr_ha);
    expect(r1.expected_loss_se).toBe(r2.expected_loss_se);
    expect(r1.cvar_loss_inr_ha).toBe(r2.cvar_loss_inr_ha);
    expect(r1.cvar_se).toBe(r2.cvar_se);
    expect(r1.expected_loss_se).toBeGreaterThan(0);
  });

  it("Monte Carlo chart selection always matches the selected strategy row", () => {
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

    // Default resolves to recommended best_intervention
    const def = resolveSelectedStrategy(opt, null);
    expect(def?.name).toBe(opt.best_intervention.name);
    expect(def?.expected_loss_inr_ha).toBe(opt.best_intervention.expected_loss_inr_ha);
    expect(def?.cvar_loss_inr_ha).toBe(opt.best_intervention.cvar_loss_inr_ha);

    // Selecting any specific row resolves to that exact row's numbers and distribution
    const delayRow = opt.candidates.find((c) => c.name === "Delay Irrigation 2 Days")!;
    const selected = resolveSelectedStrategy(opt, "Delay Irrigation 2 Days");
    expect(selected?.name).toBe("Delay Irrigation 2 Days");
    expect(selected?.expected_loss_inr_ha).toBe(delayRow.expected_loss_inr_ha);
    expect(selected?.cvar_loss_inr_ha).toBe(delayRow.cvar_loss_inr_ha);
    expect(selected?.loss_distribution?.length).toBe(1000);
  });

  it("Group 4: agriTwinClient runs on-device without calling /api/v1/agri/ network endpoints", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const localFarm = await agriTwinClient.getFarm();
    expect(localFarm.is_sample_farm).toBe(true);
    const opt = await agriTwinClient.optimize(localFarm.zones, {
      horizon_days: 7,
      water_budget_mm: 60,
      lambda_cvar: 0.5,
      mu_water: 15,
      alpha: 0.9,
      rainfall_multiplier: 1.0,
      n_monte_carlo: 1000,
      seed: 42,
    });
    expect(opt.candidates.length).toBeGreaterThanOrEqual(4);
    const agriCalls = fetchSpy.mock.calls.filter((args) => String(args[0]).includes("/api/v1/agri/"));
    expect(agriCalls.length).toBe(0);
    fetchSpy.mockRestore();
  });

  it("Group 4: buildOptimizeRequestPayload aligns with backend OptimizeRequest schema (n_monte_carlo <= 5000)", () => {
    const payload = buildOptimizeRequestPayload({
      horizon_days: 7,
      water_budget_mm: 60,
      lambda_cvar: 0.5,
      mu_water: 15,
      alpha: 0.9,
      rainfall_multiplier: 1.0,
      n_monte_carlo: 1000,
      seed: 42,
    });
    expect(payload.n_monte_carlo).toBe(1000);
    expect(payload.n_monte_carlo).toBeLessThanOrEqual(5000);
    expect(payload.seed).toBe(42);
    expect(payload.horizon_days).toBeGreaterThanOrEqual(1);
    expect(payload.horizon_days).toBeLessThanOrEqual(21);
  });

  it("Group 4: different scenario inputs produce different optimization outcomes", () => {
    const dryOpt = localOptimize(farm.zones, {
      horizon_days: 7,
      water_budget_mm: 60,
      lambda_cvar: 0.5,
      mu_water: 15,
      alpha: 0.9,
      rainfall_multiplier: 0.0,
      n_monte_carlo: 1000,
      seed: 42,
    });
    const wetOpt = localOptimize(farm.zones, {
      horizon_days: 7,
      water_budget_mm: 60,
      lambda_cvar: 0.5,
      mu_water: 15,
      alpha: 0.9,
      rainfall_multiplier: 1.5,
      n_monte_carlo: 1000,
      seed: 42,
    });
    expect(dryOpt.best_intervention.expected_loss_inr_ha).not.toBe(
      wetOpt.best_intervention.expected_loss_inr_ha
    );
    expect(dryOpt.best_intervention.cvar_loss_inr_ha).not.toBe(
      wetOpt.best_intervention.cvar_loss_inr_ha
    );
  });
});
