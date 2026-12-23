import { test, expect } from "@playwright/test";
import { expectHeroContrast, HERO_VIEWPORTS } from "./contrast";

// The home page is only shown to signed-out visitors (signed-in users go to /feed).
test.use({ storageState: { cookies: [], origins: [] } });

test.describe("Home page — intro film", () => {
  for (const locale of ["en", "he"]) {
    test(`shows the intro video after How it works (${locale})`, async ({ page, request }) => {
      await page.goto(`/${locale}`);

      const section = page.locator('section[aria-labelledby="video-heading"]');
      await expect(section).toBeVisible();

      const video = section.locator("video");
      await expect(video).toHaveAttribute("controls", "");
      await expect(video).not.toHaveAttribute("autoplay", /.*/);

      const src = await video.getAttribute("src");
      const poster = await video.getAttribute("poster");
      expect((await request.get(src!)).ok()).toBe(true);
      expect((await request.get(poster!)).ok()).toBe(true);

      // Sits directly after the "How it works" section
      const previousId = await section.evaluate(
        (el) => el.previousElementSibling?.getAttribute("aria-labelledby")
      );
      expect(previousId).toBe("how-heading");
    });
  }
});


test.describe("Home page — hero text contrast", () => {
  for (const viewport of HERO_VIEWPORTS) {
    test(`meets AA at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/en", { waitUntil: "networkidle" });
      await expectHeroContrast(page, [
        { selector: "#hero-heading + p", min: 4.5 }, // 18px body text
        { selector: '#hero-heading span[lang="he"]', min: 3 }, // large text
      ]);
    });
  }
});
