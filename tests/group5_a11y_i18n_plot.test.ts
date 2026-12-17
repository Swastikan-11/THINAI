import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import "fake-indexeddb/auto";
import { db } from "../src/services/db";
import { savePlot, getPlots } from "../src/services/farmRecordService";
import { getLanguageReviewStatus } from "../src/services/languageSafetyService";

describe("Group 5: Design Tokens, JSX i18n Lint & Offline Plot Deduplication", () => {
  it("5a: zero sub-14px text-[...px] classes remain in src/", () => {
    const srcDir = path.resolve(process.cwd(), "src");
    const sub14Regex = /\btext-\[(?:[0-9]|1[0-3])px\]/g;
    const hits: string[] = [];

    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".d.ts")) {
          const text = fs.readFileSync(full, "utf8");
          if (sub14Regex.test(text)) hits.push(path.relative(process.cwd(), full));
        }
      }
    };
    walk(srcDir);
    expect(hits).toEqual([]);
  });

  it("5a: theme.css defines --text-body-min (14px), --text-input-min (16px), and --touch-target-min (44px)", () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), "src/styles/theme.css"), "utf8");
    expect(css).toContain("--text-body-min: 14px;");
    expect(css).toContain("--text-input-min: 16px;");
    expect(css).toContain("--touch-target-min: 44px;");
  });

  it("5b: guarded JSX files contain zero banned hard-coded strings and all 23 locales carry the new keys", () => {
    const guarded = [
      "src/app/App.tsx",
      "src/app/components/FieldSelector.tsx",
      "src/app/components/SyncStatusBar.tsx",
    ];
    const banned = [
      "Main Plot - North",
      "Live GPS",
      "6 Sub-Scores",
      "What-If Lab",
      "Offline • ஆஃப்லைன்",
      "Online • இணைப்பில்",
      "pending • காத்திருக்கிறது",
    ];
    for (const rel of guarded) {
      const content = fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
      for (const lit of banned) {
        expect(content.includes(`"${lit}"`) || content.includes(`>${lit}<`)).toBe(false);
      }
    }

    const keys = [
      "mainPlotNorth",
      "liveGps",
      "sixSubScores",
      "whatIfLab",
      "syncOffline",
      "syncOnline",
      "syncSyncing",
      "syncSynced",
      "syncPending",
      "syncQueue",
      "syncGoOnline",
      "syncRetry",
    ];
    const localesDir = path.resolve(process.cwd(), "locales");
    const files = fs
      .readdirSync(localesDir)
      .filter((f) => f.endsWith(".json") && f !== "status.json" && f !== "glossary.json");
    expect(files.length).toBe(23);
    for (const f of files) {
      const dict = JSON.parse(fs.readFileSync(path.join(localesDir, f), "utf8"));
      for (const k of keys) {
        expect(typeof dict[k]).toBe("string");
        expect(dict[k].trim().length).toBeGreaterThan(0);
      }
    }

    // Safety review status invariant remains intact
    expect(getLanguageReviewStatus("en").safetyContentVerified).toBe(true);
    expect(getLanguageReviewStatus("ta").safetyContentVerified).toBe(true);
    expect(getLanguageReviewStatus("hi").safetyContentVerified).toBe(false);
    expect(getLanguageReviewStatus("ur").safetyContentVerified).toBe(false);
  });

  it("5c: savePlot prevents duplicate plots in Dexie for the same user", async () => {
    const uid = "test-offline-farmer";
    await db.plots.where("userId").equals(uid).delete();

    await savePlot({
      userId: uid,
      farmId: `farm-${uid}`,
      name: "South Paddy Field",
      areaAcres: 1.5,
      soilType: "Clay Loam",
      currentCrop: "Paddy",
      cropVariety: "CO 51",
      sowingDate: "2026-06-15",
      cropStage: "Vegetative",
      status: "ACTIVE",
    });

    await expect(
      savePlot({
        userId: uid,
        farmId: `farm-${uid}`,
        name: "  south paddy field ",
        areaAcres: 1.5,
        soilType: "Clay Loam",
        currentCrop: "Paddy",
        cropVariety: "CO 51",
        sowingDate: "2026-06-15",
        cropStage: "Vegetative",
        status: "ACTIVE",
      })
    ).rejects.toThrow("DUPLICATE_PLOT");

    const plots = await getPlots(uid);
    expect(plots.length).toBe(1);
    expect(plots[0].name).toBe("South Paddy Field");
  });
});
