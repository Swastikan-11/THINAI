import { describe, it, expect } from "vitest";
import { createSamplePaddyFarmV2 } from "../src/services/agriTwinGeometry";
import {
  detectWebGLSupport,
  getLayerMeta3D,
  getZone3DColor,
  Layer3DId,
} from "../src/app/components/AgriTwin3DView";

describe("Agri Twin v2 Phase 2: Optional 3D View Layers, Legends & Fallback", () => {
  const farm = createSamplePaddyFarmV2("farmer-1", "uid-1");
  const layers: Layer3DId[] = ["terrain", "soil", "crop", "irrigation", "weather"];

  it("falls back cleanly to 2D when browser WebGL is unavailable", () => {
    const res = detectWebGLSupport();
    expect(res.ok).toBe(false);
    expect(res.reason).toBeTruthy();
  });

  it("matches every rendered zone colour to its layer legend and includes provenance labels", () => {
    for (const layer of layers) {
      const meta = getLayerMeta3D(farm, layer, 5.2, 31);
      expect(meta.legend.length).toBeGreaterThanOrEqual(2);
      expect(meta.provenance).toBeTruthy();
      const legendColors = new Set(meta.legend.map((i) => i.color));

      for (const z of farm.zones) {
        const col = getZone3DColor(z, farm, layer, 5.2);
        expect(legendColors.has(col)).toBe(true);
      }
    }
    expect(getLayerMeta3D(farm, "weather", 5.2, 31).provenance).toBe("FORECAST");
  });
});
