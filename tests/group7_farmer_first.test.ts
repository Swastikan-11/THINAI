import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  getAreaUnit,
  setAreaUnit,
  formatAreaFromAcres,
  buildFarmerShareText,
  shareFarmerSummary,
  getSharedProfiles,
  saveSharedProfile,
  getActiveSharedProfileId,
  setActiveSharedProfileId,
  hasSeenGuidedFirstScan,
  markGuidedFirstScanDone,
} from "../src/services/farmerUXService";
import { hasWorkingSpeechVoice, speakText } from "../src/services/voiceAssistant";

describe("Group 7: Farmer-First Features", () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => void store.clear(),
    });
  });

  it("converts and persists area units (acre / cent / hectare)", () => {
    expect(getAreaUnit()).toBe("acre");
    expect(formatAreaFromAcres(2, "acre")).toBe("2 acres");
    expect(formatAreaFromAcres(1.5, "cent")).toBe("150 cents");
    expect(formatAreaFromAcres(1, "hectare")).toBe("0.40 ha");

    setAreaUnit("cent");
    expect(getAreaUnit()).toBe("cent");
    expect(formatAreaFromAcres(2)).toBe("200 cents");
  });

  it("builds plain share summary with source and date and invokes navigator.share when available", async () => {
    const shareMock = vi.fn(async () => {});
    vi.stubGlobal("navigator", { share: shareMock });

    const payload = {
      title: "Delay irrigation 2 days",
      summary: "Rain forecast tomorrow — hold irrigation.",
      source: "THINAI (On-Device Advisory)",
      date: "2026-12-17",
    };
    const text = buildFarmerShareText(payload);
    expect(text).toContain("Source: THINAI (On-Device Advisory)");
    expect(text).toContain("Date: 2026-12-17");

    const res = await shareFarmerSummary(payload);
    expect(res).toBe("shared");
    expect(shareMock).toHaveBeenCalledTimes(1);
  });

  it("supports shared-phone profile switching without logout", () => {
    const initial = getSharedProfiles();
    expect(initial.length).toBeGreaterThanOrEqual(2);

    saveSharedProfile({
      id: "farmer-3",
      name: "Selvi",
      primaryCrop: "Banana",
      language: "Tamil",
    });
    setActiveSharedProfileId("farmer-3");
    expect(getActiveSharedProfileId()).toBe("farmer-3");
    expect(getSharedProfiles()[0].name).toBe("Selvi");
  });

  it("tracks guided first scan completion state", () => {
    expect(hasSeenGuidedFirstScan()).toBe(false);
    markGuidedFirstScanDone();
    expect(hasSeenGuidedFirstScan()).toBe(true);
  });

  it("checks speechSynthesis.getVoices() before enabling read-aloud for a language", () => {
    expect(hasWorkingSpeechVoice("ta-IN")).toBe(false);
    expect(speakText("வணக்கம்", "ta-IN")).toBe(false);

    vi.stubGlobal("window", {
      speechSynthesis: {
        getVoices: () => [{ lang: "en-IN", name: "English India" }],
        cancel: vi.fn(),
        speak: vi.fn(),
      },
    });
    expect(hasWorkingSpeechVoice("en-IN")).toBe(true);
    expect(hasWorkingSpeechVoice("ta-IN")).toBe(false);
  });
});
