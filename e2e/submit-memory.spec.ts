import { test, expect, type Page } from "@playwright/test";
import { TEST_MEMORIAL_SLUG } from "./test-ids";

// Uses storageState from global-setup (authenticated as TEST_USER)

// Match by role, not ID: while the page streams in, React briefly keeps a hidden
// copy of the form in the DOM, and role locators ignore hidden elements.
const nameField = (page: Page) => page.getByRole("textbox", { name: "Your name" });
const textField = (page: Page) => page.getByRole("textbox", { name: "Your memory" });

test.describe("Submit memory", () => {
  test("shows the memory submission form when authenticated", async ({ page }) => {
    await page.goto(`/en/memorial/${TEST_MEMORIAL_SLUG}`);

    // Authenticated users see the form, not the sign-in CTA
    await expect(nameField(page)).toBeVisible();
    await expect(textField(page)).toBeVisible();
    await expect(page.getByRole("button", { name: /submit memory/i })).toBeVisible();
  });

  test("submits a memory and shows the success confirmation", async ({ page }) => {
    await page.goto(`/en/memorial/${TEST_MEMORIAL_SLUG}`);

    await nameField(page).fill("Playwright Submitter");
    await textField(page).fill("This is an E2E test memory submission.");

    await page.getByRole("button", { name: /submit memory/i }).click();

    // Success state: "Thank you for sharing your memory"
    await expect(
      page.getByText("Thank you for sharing your memory")
    ).toBeVisible();
  });
});
