import { describe, it, expect, beforeEach, vi } from "vitest";
import "fake-indexeddb/auto";
import { db } from "../src/services/db";
import {
  createSamplePaddyFarmV2,
  deleteFarmDataForProfile,
} from "../src/services/agriTwinGeometry";
import {
  saveOfflineReminderV2,
  getOfflineRemindersV2,
} from "../src/services/agriTwinRecommendationV2";

describe("Agri Twin v2 Phase 6: Privacy, Profile Isolation & Delete My Farm Data", () => {
  const store = new Map<string, string>();
  beforeEach(async () => {
    await db.agriTwinFarmsV2.clear();
    await db.agriTwinRuns.clear();
    await db.syncQueue.clear();
    store.clear();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => void store.clear(),
    });
  });

  it("deletes only the selected profile's farms, runs, sync items, and reminders", async () => {
    const fA = createSamplePaddyFarmV2("profile-a", "profile-a");
    const fB = createSamplePaddyFarmV2("profile-b", "profile-b");
    await db.agriTwinFarmsV2.put(fA);
    await db.agriTwinFarmsV2.put(fB);

    await db.agriTwinRuns.put({
      id: "run-a",
      schemaVersion: 5,
      userId: "profile-a",
      farmId: fA.id,
      timestamp: new Date().toISOString(),
      scenarioInputs: {},
      userReadings: [],
      bestIntervention: "Risk-Aware",
      expectedLossInrHa: 5000,
      cvarLossInrHa: 6000,
      waterUsedMm: 55,
      seed: 42,
      nMonteCarlo: 1000,
      pendingSync: true,
      synced: false,
    });

    saveOfflineReminderV2(fA.id, "Check A", "2026-12-22 07:00");
    saveOfflineReminderV2(fB.id, "Check B", "2026-12-22 07:00");

    const res = await deleteFarmDataForProfile("profile-a", db);
    expect(res.farmsDeleted).toBe(1);
    expect(res.runsDeleted).toBe(1);
    expect(res.remindersDeleted).toBe(1);

    expect((await db.agriTwinFarmsV2.where("profileId").equals("profile-a").toArray()).length).toBe(0);
    expect((await db.agriTwinFarmsV2.where("profileId").equals("profile-b").toArray()).length).toBe(1);
    expect(getOfflineRemindersV2().map((r) => r.farmId)).toEqual([fB.id]);
  });

  it("defaults gpsConsent to false and stores no coordinates without consent", () => {
    const sample = createSamplePaddyFarmV2("profile-a", "profile-a");
    expect(sample.gpsConsent).toBe(false);
    expect(sample.latitude).toBeUndefined();
    expect(sample.longitude).toBeUndefined();
  });
});
