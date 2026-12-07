import { createServer } from "vite";

const server = await createServer({ server: { middlewareMode: true }, appType: "custom" });
try {
  const mod = await server.ssrLoadModule("/src/services/agriTwinService.ts");
  const { buildLocalSeededFarm, agriTwinClient } = mod;

  const farm = buildLocalSeededFarm();
  const baselineScenario = {
    name: "Baseline Schedule",
    horizon_days: 7,
    irrigation_delay_days: 0,
    irrigation_mm_per_event: 28,
    irrigation_interval_days: 3,
    rainfall_multiplier: 1.0,
    fertilizer_n_kg_ha: 0,
    crop_override: "Paddy (Rice)",
  };

  const opt = await agriTwinClient.optimize(farm.zones, {
    horizon_days: 7,
    water_budget_mm: 60,
    lambda_cvar: 0.5,
    mu_water: 15,
    alpha: 0.9,
    rainfall_multiplier: 1.0,
    baseline_scenario: baselineScenario,
  });

  const baselineRisk = await agriTwinClient.evaluateRisk(farm.zones, baselineScenario, 0.9);
  const delayScenario = { ...baselineScenario, name: "Delay 2 Days", irrigation_delay_days: 2 };
  const delaySim = await agriTwinClient.simulate(farm.zones, delayScenario);
  const pred = await agriTwinClient.predict(farm.zones, 3);

  // Compute sampling SE of baselineRisk (N=120, tail=12)
  const losses = baselineRisk.loss_distribution;
  const meanL = losses.reduce((a, b) => a + b, 0) / losses.length;
  const stdL = Math.sqrt(losses.reduce((a, b) => a + (b - meanL) ** 2, 0) / Math.max(1, losses.length - 1));
  const seMean = stdL / Math.sqrt(losses.length);
  const sorted = [...losses].sort((a, b) => a - b);
  const tail = sorted.slice(Math.floor(0.9 * sorted.length));
  const tailMean = tail.reduce((a, b) => a + b, 0) / tail.length;
  const tailStd = Math.sqrt(tail.reduce((a, b) => a + (b - tailMean) ** 2, 0) / Math.max(1, tail.length - 1));
  const seCvar = tailStd / Math.sqrt(tail.length);

  console.log("=== F1 & F2: STRATEGY RANKING (budget=60mm, lambda=0.5, mu=15) ===");
  for (const c of opt.candidates) {
    console.log(
      `${c.name} | water=${c.water_used_mm}mm | overBudget=${c.water_used_mm > 60.5} | E[L]=${c.expected_loss_inr_ha} | CVaR=${c.cvar_loss_inr_ha} | fail=${(c.crop_failure_prob * 100).toFixed(1)}% | obj=${c.objective_score}`
    );
  }
  console.log("Starred Recommended:", opt.best_intervention.name);

  console.log("\n=== F3: MONTE CARLO CHART VS RECOMMENDED ===");
  console.log("Chart bound to baselineScenario:", {
    E_L: baselineRisk.expected_loss_inr_ha,
    CVaR_90: baselineRisk.cvar_loss_inr_ha,
    N: baselineRisk.n_monte_carlo,
  });
  console.log("Recommended plan row:", {
    name: opt.best_intervention.name,
    E_L: opt.best_intervention.expected_loss_inr_ha,
    CVaR_90: opt.best_intervention.cvar_loss_inr_ha,
  });

  console.log("\n=== F4: PREDICTION METRICS (HARDCODED SYNTHETIC) ===");
  console.log(pred.model_metrics);

  console.log("\n=== F5: DELAY 2 DAYS ZONE BREAKDOWN ===");
  console.log("Mean stress:", delaySim.mean_stress, "Expected loss:", delaySim.expected_loss_inr_ha);
  for (const z of delaySim.zones.slice(0, 4)) {
    console.log(`${z.zone_name}: init=${z.initial_moisture}, final=${z.final_moisture}, maxStress=${z.max_stress}, loss=${z.estimated_loss_inr_ha}`);
  }

  console.log("\n=== F7: MONTE CARLO SAMPLING ERROR (N=120, tail=12) ===");
  console.log({
    n_samples: losses.length,
    tail_count: tail.length,
    mean_loss: Number(meanL.toFixed(2)),
    se_mean: Number(seMean.toFixed(2)),
    cvar_90: Number(tailMean.toFixed(2)),
    se_cvar_tail: Number(seCvar.toFixed(2)),
  });

  console.log("\n=== F8: SAMPLE FARM PROVENANCE ===");
  console.log({
    farm_name: farm.farm_name,
    zone0: {
      name: farm.zones[0].name,
      moisture: farm.zones[0].moisture,
      N: farm.zones[0].nitrogen,
      P: farm.zones[0].phosphorus,
      K: farm.zones[0].potassium,
    },
  });
} finally {
  await server.close();
}
