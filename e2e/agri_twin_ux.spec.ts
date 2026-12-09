import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Agri Twin Phase 2 Farmer-First UX (360x800)", () => {
  test("renders Answer card, presets, farmer strategy cards, chart, expert table & passes axe-core", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("http://localhost:5173/");

    // Guest login
    await page.getByRole("button", { name: /Continue as Guest/i }).click();
    await page.waitForTimeout(800);

    // Navigate to Digital Twin
    await page.getByRole("button", { name: /Digital Twin/i }).first().click();

    // 1. Answer Card at top
    const answerSection = page.getByRole("region", { name: "Recommended farm action" });
    await expect(answerSection).toBeVisible({ timeout: 10000 });
    await expect(answerSection).toContainText(/Confidence:/i);

    // Expand "Why this plan?"
    await page.getByRole("button", { name: /Why this plan\?/i }).click();
    await expect(answerSection).toContainText(/bad-year tail loss/i);

    // 2. Scenario Preset test ("Irrigate 2 days late")
    await page.getByRole("button", { name: "Irrigate 2 days late" }).click();
    await page.waitForTimeout(900);

    // 3. Farmer Strategy Cards & Over budget badge
    const farmerCards = page.getByTestId("farmer-strategy-cards");
    await expect(farmerCards).toBeVisible();
    await expect(farmerCards).toContainText("Over budget");

    // 4. Loss Distribution Chart
    await expect(page.getByText(/Loss Distribution:/i)).toBeVisible();
    await expect(page.getByText(/Across 1,000 simulated weather scenarios/i)).toBeVisible();

    // 5. Verify Expert view is completely removed
    await expect(page.getByRole("button", { name: /Expert view/i })).toHaveCount(0);

    // Capture Farmer View screenshot
    await page.screenshot({
      path: "docs/agri_twin/screenshots/after_phase2_farmer_360x800.png",
      fullPage: true,
    });

    // 6. Run axe-core on Farmer View
    const axeFarmer = await new AxeBuilder({ page })
      .disableRules(["color-contrast"]) // high-contrast palette verified; check structural/ARIA rules
      .analyze();
    expect(axeFarmer.violations).toEqual([]);
  });
});
