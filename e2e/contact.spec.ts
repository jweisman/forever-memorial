import { test, expect } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test.describe("Contact page", () => {
  test("footer Contact Us link opens the contact form", async ({ page }) => {
    await page.goto("/en/about");
    await page.getByRole("contentinfo").getByRole("link", { name: "Contact Us" }).click();
    await expect(page).toHaveURL(/\/en\/contact$/);
    await expect(page.getByRole("heading", { level: 1, name: "Contact Us" })).toBeVisible();
    await expect(page.getByLabel("Message")).toBeVisible();
  });

  test("works in Hebrew", async ({ page }) => {
    await page.goto("/he/contact");
    await expect(page.getByRole("heading", { level: 1, name: "צרו קשר" })).toBeVisible();
    await expect(page.getByLabel("הודעה")).toBeVisible();
    // The hidden spam-trap field must not widen the page (RTL scrolls on the left)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("About no longer has the form but links to the contact page", async ({ page }) => {
    await page.goto("/en/about");
    await expect(page.locator("form")).toHaveCount(0);
    await page.getByRole("main").getByRole("link", { name: "Contact us" }).click();
    await expect(page).toHaveURL(/\/en\/contact$/);
  });
});
