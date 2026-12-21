import { describe, it, expect, beforeEach } from "vitest";
import "fake-indexeddb/auto";
import { db } from "../src/services/db";
import {
  rectAreaSqM,
  computePolygonAreaSqM,
  computePolygonBounds,
  sqMToAcres,
  sqMToHa,
  sqMToCents,
  splitRectIntoGrid,
  createSamplePaddyFarmV2,
  isPaddyCrop,
} from "../src/services/agriTwinGeometry";

describe("Agri Twin v2 Phase 1: Geometry Service & Dexie v6 Farm Schema", () => {
  beforeEach(async () => {
    await db.agriTwinFarmsV2.clear();
  });

  it("computes rectangle and polygon areas accurately via shoelace formula", () => {
    expect(rectAreaSqM(120, 90)).toBe(10800);
    const poly: Array<[number, number]> = [
      [0, 0],
      [120, 0],
      [120, 90],
      [0, 90],
    ];
    expect(computePolygonAreaSqM(poly)).toBe(10800);
  });

  it("converts square metres to acres, hectares, and cents consistently", () => {
    expect(sqMToHa(10000)).toBe(1);
    expect(sqMToAcres(4046.8564224)).toBeCloseTo(1, 4);
    expect(sqMToCents(4046.8564224)).toBeCloseTo(100, 1);
  });

  it("splits rectangle into grid zones whose areas sum to total farm area", () => {
    const zones = splitRectIntoGrid({
      widthM: 120,
      lengthM: 90,
      rows: 3,
      cols: 4,
      crop: "Paddy (Rice)",
      variety: "CO 51",
      growthStage: "Tillering",
      sowingDate: "2026-11-10",
      soilType: "Clay Loam",
      inletRow: 0,
      inletCol: 2,
      canalEdge: "north",
      provenance: "MEASURED",
    });

    expect(zones.length).toBe(12);
    const totalArea = zones.reduce((s, z) => s + z.areaSqM, 0);
    expect(totalArea).toBeCloseTo(10800, 1);

    const inlets = zones.filter((z) => z.isInlet);
    expect(inlets.length).toBe(1);
    expect(inlets[0].zoneId).toBe("z-0-2");

    const canalAdj = zones.filter((z) => z.adjacentToCanal);
    expect(canalAdj.length).toBe(4);
    expect(zones.every((z) => isPaddyCrop(z.crop) && z.waterDepthMm !== null)).toBe(true);
  });

  it("creates sample paddy farm with SAMPLE provenance on every zone and canal channel", () => {
    const sample = createSamplePaddyFarmV2("farmer-1", "uid-1");
    expect(sample.isSample).toBe(true);
    expect(sample.provenance).toBe("SAMPLE");
    expect(sample.canal?.provenance).toBe("SAMPLE");
    expect(sample.zones.length).toBe(12);
    expect(sample.zones.every((z) => z.provenance === "SAMPLE")).toBe(true);
    expect(new Set(sample.zones.map((z) => z.soilType)).size).toBeGreaterThanOrEqual(3);
    expect(new Set(sample.zones.map((z) => z.growthStage)).size).toBeGreaterThanOrEqual(2);
    expect(sample.zones.every((z) => z.waterDepthMm !== null)).toBe(true);
  });

  it("persists v2 farms in Dexie v6 isolated by shared-phone profileId", async () => {
    const f1 = createSamplePaddyFarmV2("profile-a", "uid-1");
    const f2 = { ...createSamplePaddyFarmV2("profile-b", "uid-1"), name: "Lakshmi Farm" };
    await db.agriTwinFarmsV2.put(f1);
    await db.agriTwinFarmsV2.put(f2);

    const aList = await db.agriTwinFarmsV2.where("profileId").equals("profile-a").toArray();
    const bList = await db.agriTwinFarmsV2.where("profileId").equals("profile-b").toArray();
    expect(aList.length).toBe(1);
    expect(bList.length).toBe(1);
    expect(bList[0].name).toBe("Lakshmi Farm");
  });

  it("computes bounding box for custom irregular polygons", () => {
    const poly: Array<[number, number]> = [
      [10, 20],
      [110, 20],
      [130, 100],
      [20, 100],
    ];
    const b = computePolygonBounds(poly);
    expect(b.widthM).toBe(120);
    expect(b.lengthM).toBe(80);
    expect(computePolygonAreaSqM(poly)).toBeGreaterThan(0);
  });
});
