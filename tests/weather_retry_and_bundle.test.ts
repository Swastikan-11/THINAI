import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import "fake-indexeddb/auto";
import { db } from "../src/services/db";
import { getLiveWeather } from "../src/services/weatherService";
import { fetchLiveAgmarknetPrice } from "../src/services/marketService";
import { syncManager } from "../src/services/syncService";

describe("Group 6: Weather Retry/Backoff, Cache Age & Zero 503 Console Error Spam", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    await db.cachedWeather.clear();
    vi.spyOn(syncManager, "isOfflineActive").mockReturnValue(false);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("retries with backoff on HTTP 503 and succeeds when a retry returns 200", async () => {
    let calls = 0;
    globalThis.fetch = vi.fn(async () => {
      calls++;
      if (calls < 3) {
        return new Response("Service Unavailable", { status: 503 });
      }
      return new Response(
        JSON.stringify({
          current: {
            temperature_2m: 29.4,
            relative_humidity_2m: 72,
            apparent_temperature: 31.2,
            precipitation: 0,
            weather_code: 1,
            wind_speed_10m: 9,
            time: "2026-12-17T12:00",
          },
          hourly: { time: ["2026-12-17T12:00"], temperature_2m: [29.4], precipitation_probability: [10] },
          daily: {
            time: ["2026-12-17", "2026-12-18"],
            weather_code: [1, 2],
            temperature_2m_max: [32, 31],
            temperature_2m_min: [23, 22],
            precipitation_sum: [0, 1.2],
            precipitation_probability_max: [10, 20],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const errSpy = vi.spyOn(console, "error");
    const wx = await getLiveWeather("Coimbatore", { maxRetries: 2, backoffBaseMs: 1 });
    expect(calls).toBe(3);
    expect(wx.status).toBe("LIVE");
    expect(wx.isAvailable).toBe(true);
    expect(errSpy).not.toHaveBeenCalled();
  });

  it("falls back to cached forecast with cache age and zero console.error spam when all 503 retries fail", async () => {
    const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    await db.cachedWeather.put({
      district: "Coimbatore",
      source: "Open-Meteo (~11 km grid, Coimbatore)",
      fetched_at: tenMinAgo,
      expires_at: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
      data_version: "v1.0",
      location: "Coimbatore",
      isOutdated: false,
      data: {
        isAvailable: true,
        status: "LIVE",
        temperature: 28,
        condition: "Partly Cloudy",
        conditionIcon: "🌤️",
        feelsLike: 30,
        humidity: 70,
        windSpeed: 10,
        rainProbability: 15,
        rainfallMmExpected: 1.5,
        uvIndex: 6,
        hourly: [],
        forecast7Day: [],
        alerts: [],
        updatedAt: "12:00 PM",
        lastUpdatedLabel: "Just now",
        source: "Open-Meteo",
      },
    });

    globalThis.fetch = vi.fn(async () => new Response("Service Unavailable", { status: 503 })) as any;
    const errSpy = vi.spyOn(console, "error");
    const warnSpy = vi.spyOn(console, "warn");

    const wx = await getLiveWeather("Coimbatore", { maxRetries: 2, backoffBaseMs: 1 });
    expect(wx.status).toBe("CACHED");
    expect(wx.isAvailable).toBe(true);
    expect(wx.cacheAgeMinutes).toBeGreaterThanOrEqual(9);
    expect(wx.cacheAgeText).toContain("minute(s) ago");
    expect(wx.lastUpdatedLabel).toContain("Cached:");
    expect(errSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("marketService.ts does not embed any hardcoded data.gov.in API key", () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), "src/services/marketService.ts"), "utf8");
    expect(src).not.toMatch(/579b464db66ec23bdd000001[a-z0-9]+/i);
  });

  it("6c: fetchLiveAgmarknetPrice reads static ./data/mandi_tn.json without client API key and caches to Dexie", async () => {
    await db.cachedMarket.clear();
    globalThis.fetch = vi.fn(async (url: any) => {
      if (String(url).includes("mandi_tn.json")) {
        return new Response(
          JSON.stringify({
            fetchedAt: "2026-12-17T02:30:00Z",
            source: "Data sourced from Open Government Data (OGD) Platform India - data.gov.in",
            license: "Government Open Data License - India (GODL)",
            records: [
              {
                commodity_id: "paddy",
                commodity: "Paddy(Dhan)(Common)",
                variety: "CO 51",
                market: "Pollachi",
                district: "Coimbatore",
                state: "Tamil Nadu",
                modal_price: 2350,
                min_price: 2200,
                max_price: 2450,
                arrival_date: "17/12/2026",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    }) as any;

    const res = await fetchLiveAgmarknetPrice("paddy", "Coimbatore", "");
    expect(res.isAvailable).toBe(true);
    expect(res.modalPricePerQuintal).toBe(2350);
    expect(res.source).toContain("data.gov.in");
  });
});
