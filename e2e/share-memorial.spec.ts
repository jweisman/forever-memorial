import { test, expect } from "@playwright/test";
import { TEST_MEMORIAL_SLUG, TEST_MEMORIAL_NAME } from "./test-ids";

const PAGE = `/en/memorial/${TEST_MEMORIAL_SLUG}`;

test.describe("How-to-share clip — visitors", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("opens the clip in a modal and closes it with Escape", async ({ page }) => {
    await page.goto(PAGE);
    const section = page.locator("#share-memory");
    // Nothing loads the video until the visitor asks for it
    await expect(section.locator("video")).toHaveCount(0);

    await section.getByRole("button", { name: /watch how to share a memory/i }).click();
    const dialog = page.getByRole("dialog", { name: /watch how to share a memory/i });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("video")).toHaveAttribute("src", "/videos/share-memory-en.mp4");

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.locator("video")).toHaveCount(0);
  });

  test("link preview uses a permanent Leolam image and title", async ({ page, request }) => {
    await page.goto(PAGE);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      `${TEST_MEMORIAL_NAME} · Leolam`
    );
    const image = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect(image).toMatch(/^https?:\/\//); // absolute, as crawlers require
    expect(image).not.toContain("X-Amz-"); // never a presigned (expiring) S3 URL
    const res = await request.get(image!);
    expect(res.ok()).toBe(true);
    expect(res.headers()["content-type"]).toBe("image/jpeg");
  });
});

test.describe("Invite others — owner", () => {
  test("prefills the message and builds WhatsApp, email and copy actions", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(PAGE);

    await page.getByRole("button", { name: "Invite others" }).click();
    const dialog = page.getByRole("dialog", { name: "Invite family and friends" });
    await expect(dialog).toBeVisible();

    const message = dialog.getByLabel("Message");
    await expect(message).toHaveValue(new RegExp(`I started for ${TEST_MEMORIAL_NAME}`));
    await message.fill("Please share a memory.");

    const link = `/memorial/${TEST_MEMORIAL_SLUG}#share-memory`;
    const whatsapp = await dialog.getByRole("link", { name: "WhatsApp" }).getAttribute("href");
    expect(decodeURIComponent(whatsapp!)).toMatch(
      new RegExp(`^https://wa\\.me/\\?text=Please share a memory\\.\\n\\nhttps?://.+${link}$`)
    );
    const email = await dialog.getByRole("link", { name: "Email" }).getAttribute("href");
    expect(decodeURIComponent(email!)).toContain(`subject=Share a memory of ${TEST_MEMORIAL_NAME}`);

    await dialog.getByRole("button", { name: "Copy message" }).click();
    await expect(page.getByText("Message copied")).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toMatch(new RegExp(`^Please share a memory\\.\\n\\nhttps?://.+${link}$`));
  });
});
