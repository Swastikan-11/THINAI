import { test, expect } from "@playwright/test";

const ROUTES = [
  "home",
  "doctor",
  "library",
  "services",
  "whatif",
  "market",
  "schemes",
  "calculator",
  "records",
  "ai",
  "mycrop",
  "profile",
  "editprofile",
  "fieldAccuracy",
];

test.describe("Production Bundle Route Smoke Check (vite preview)", () => {
  test("visits every route without pageerror, console.error, or empty body", async ({ page }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];

    page.on("pageerror", (err) => pageErrors.push(String(err)));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const txt = msg.text();
        // Ignore transient third-party network errors if offline/rate-limited, fail on JS/React errors
        if (!txt.includes("open-meteo.com") && !txt.includes("Failed to load resource")) {
          consoleErrors.push(txt);
        }
      }
    });

    await page.goto("/?screen=home", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1200);
    const guestBtn = page.locator('button:has-text("Guest"), button:has-text("Continue as Guest")').first();
    if (await guestBtn.isVisible().catch(() => false)) {
      await guestBtn.click();
      await page.waitForTimeout(1000);
    }

    for (const route of ROUTES) {
      await page.evaluate((r) => {
        (window as any).setThinaiScreen?.(r);
      }, route);
      await page.waitForTimeout(800);
      const bodyLen = await page.evaluate(() => (document.body.innerText || "").trim().length);
      expect(bodyLen, `Route "${route}" rendered an empty body`).toBeGreaterThan(20);
    }

    expect(pageErrors, `Uncaught pageerrors: ${pageErrors.join(" | ")}`).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join(" | ")}`).toEqual([]);
  });
});
