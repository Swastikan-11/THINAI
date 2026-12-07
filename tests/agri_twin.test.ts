import { describe, it, expect } from "vitest";
import { parseWhatIfChatIntent } from "../src/services/aiAssistantService";
import { agriTwinClient, buildLocalSeededFarm } from "../src/services/agriTwinService";

describe("Risk-Aware Spatial Digital Twin (Agri Twin)", () => {
  it("parses natural-language what-if queries into structured scenarios", () => {
    const s1 = parseWhatIfChatIntent("What happens if I delay irrigation by two days?");
    expect(s1).not.toBeNull();
    expect(s1?.irrigation_delay_days).toBe(2);
    expect(s1?.rainfall_multiplier).toBe(1.0);

    const s2 = parseWhatIfChatIntent("Simulate lower rainfall and add fertilizer");
    expect(s2).not.toBeNull();
    expect(s2?.rainfall_multiplier).toBeLessThan(1.0);
    expect(s2?.fertilizer_n_kg_ha).toBeGreaterThan(0);

    const s3 = parseWhatIfChatIntent("How do I control stem borer in paddy?");
    expect(s3).toBeNull();
  });

  it("seeds 4x4 spatial farm grid with valid soil moisture bounds", () => {
    const farm = buildLocalSeededFarm();
    expect(farm.grid_rows).toBe(4);
    expect(farm.grid_cols).toBe(4);
    expect(farm.zones).toHaveLength(16);
    for (const z of farm.zones) {
      expect(z.moisture).toBeGreaterThanOrEqual(z.theta_wp);
      expect(z.moisture).toBeLessThanOrEqual(z.theta_fc);
      expect(z.stress_index).toBeGreaterThanOrEqual(0);
      expect(z.stress_index).toBeLessThanOrEqual(1);
    }
  });

  it("simulates delay irrigation 2 days and quantifies CVaR >= Expected Loss", async () => {
    const farm = buildLocalSeededFarm();
    const scenario = {
      name: "Delay Irrigation 2 Days",
      horizon_days: 7,
      irrigation_delay_days: 2,
      irrigation_mm_per_event: 28,
      irrigation_interval_days: 3,
      rainfall_multiplier: 1.0,
      fertilizer_n_kg_ha: 0,
    };

    const sim = await agriTwinClient.simulate(farm.zones, scenario);
    expect(sim.horizon_days).toBe(7);
    expect(sim.zones).toHaveLength(16);

    const risk = await agriTwinClient.evaluateRisk(farm.zones, scenario, 0.9);
    expect(risk.cvar_loss_inr_ha).toBeGreaterThanOrEqual(risk.expected_loss_inr_ha);
    expect(risk.loss_distribution.length).toBeGreaterThan(0);
  });

  it("runs risk-aware optimizer returning ranked plans, 90% interval, CVaR, and water saved", async () => {
    const farm = buildLocalSeededFarm();
    const opt = await agriTwinClient.optimize(farm.zones, {
      horizon_days: 7,
      water_budget_mm: 60,
      lambda_cvar: 0.6,
      mu_water: 20,
      alpha: 0.9,
      rainfall_multiplier: 1.0,
    });

    expect(opt.best_intervention).toBeDefined();
    expect(opt.best_intervention.water_used_mm).toBeLessThanOrEqual(60.5);
    expect(opt.best_intervention.interval_90_upper).toBeGreaterThanOrEqual(
      opt.best_intervention.interval_90_lower
    );
    expect(opt.drivers.length).toBeGreaterThanOrEqual(2);
    expect(opt.explanation).toContain("CVaR");
  });
});
