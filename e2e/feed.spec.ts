import { test, expect } from "@playwright/test";
import { TEST_MEMORIAL_NAME } from "./test-ids";
import { expectHeroContrast, HERO_VIEWPORTS } from "./contrast";

// ---------------------------------------------------------------------------
// Authenticated tests (uses storageState from global-setup)
// ---------------------------------------------------------------------------

test.describe("Feed page — authenticated", () => {
  test("visiting / redirects to /feed", async ({ page }) => {
    await page.goto("/en");
    await expect(page).toHaveURL(/\/en\/feed/);
  });

  test("shows the My Legacy Pages section with seeded memorial", async ({ page }) => {
    await page.goto("/en/feed");
    await expect(page.getByRole("heading", { name: /my legacy pages/i })).toBeVisible();
    await expect(page.getByText(TEST_MEMORIAL_NAME)).toBeVisible();
  });

  for (const viewport of HERO_VIEWPORTS) {
    test(`hero text meets AA contrast at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/en/feed", { waitUntil: "networkidle" });
      await expectHeroContrast(page, [
        { selector: "p:not(.font-heading)", min: 4.5 }, // 14px subtitle
        { selector: 'span[lang="he"]', min: 3 }, // 30-36px: large text
      ]);
    });
  }
});

// ---------------------------------------------------------------------------
// Unauthenticated tests
// ---------------------------------------------------------------------------

test.describe("Feed page — unauthenticated", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("redirects unauthenticated users away from /feed", async ({ page }) => {
    await page.goto("/en/feed");
    await page.waitForURL((url) => !url.pathname.includes("/feed"), { timeout: 5000 });
    await expect(page).not.toHaveURL(/\/feed/);
  });
});
