import { describe, it, expect } from "vitest";
import { createSamplePaddyFarmV2 } from "../src/services/agriTwinGeometry";
import { runMonteCarloV2, buildPresetScenarioV2 } from "../src/services/agriTwinSimV2";
import {
  roundInr100,
  formatInr100,
  classifyRiskLevel,
  buildHistogramBinsV2,
} from "../src/app/components/AgriTwinRiskCompareV2";

describe("Agri Twin v2 Phase 4: Risk Analysis, Rounding & Readable Histogram Bins", () => {
  it("rounds rupee values to nearest Rs 100 with zero paise", () => {
    expect(roundInr100(6730.44)).toBe(6700);
    expect(roundInr100(7189.9)).toBe(7200);
    expect(formatInr100(6730.44)).not.toContain(".");
  });

  it("classifies risk levels with explicit rules", () => {
    expect(classifyRiskLevel(0.01, 4000).level).toBe("Low");
    expect(classifyRiskLevel(0.08, 9000).level).toBe("Medium");
    expect(classifyRiskLevel(0.25, 16000).level).toBe("High");
  });

  it("produces distinct readable histogram bin labels (never 3k-3k)", () => {
    const farm = createSamplePaddyFarmV2("farmer-1", "uid-1");
    const mc = runMonteCarloV2(farm, buildPresetScenarioV2("normal", 7), 1000, 0.9, 42);
    const bins = buildHistogramBinsV2(mc.lossDistribution, 6);
    expect(bins.length).toBe(6);
    const labels = bins.map((b) => b.label);
    expect(new Set(labels).size).toBe(6);
    for (const b of bins) {
      expect(b.high).toBeGreaterThan(b.low);
    }
    const totalCount = bins.reduce((s, b) => s + b.count, 0);
    expect(totalCount).toBe(1000);
  });
});
