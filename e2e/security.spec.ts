import { test, expect } from "@playwright/test";

// Each test creates its own memorial through the API and deletes it afterwards.
let memorialId: string;

test.afterEach(async ({ request }) => {
  if (memorialId) await request.delete(`/api/memorials/${memorialId}`);
});

test("user-supplied markup on a memorial page does not execute", async ({ page, request }) => {
  const created = await request.post("/api/memorials", {
    data: {
      name: "</script><script>window.__xss = 1</script>",
      dateOfDeath: "2024-01-15",
      lifeStory: "<p>Safe story</p><img src=x onerror='window.__xss = 1'>",
    },
  });
  expect(created.status()).toBe(201);
  const memorial = await created.json();
  memorialId = memorial.id;

  await page.goto(`/en/memorial/${memorial.slug}`);
  await expect(page.getByText("Safe story").first()).toBeVisible();
  expect(await page.evaluate(() => (window as { __xss?: number }).__xss)).toBeUndefined();
});

test("a withheld name never reaches the browser", async ({ request }) => {
  const memorial = await (
    await request.post("/api/memorials", {
      data: { name: "Anon Check", dateOfDeath: "2024-01-15" },
    })
  ).json();
  memorialId = memorial.id;
  const base = `/api/memorials/${memorialId}/memories`;

  const memory = await (
    await request.post(base, {
      data: { name: "Secret Submitter", text: "Quietly remembered", withholdName: true },
    })
  ).json();
  const review = await request.post(`${base}/${memory.id}/review`, {
    data: { action: "accept" },
  });
  expect(review.ok()).toBe(true);

  const html = await (await request.get(`/en/memorial/${memorial.slug}`)).text();
  expect(html).toContain("Quietly remembered");
  expect(html).not.toContain("Secret Submitter");
});

test("deleting a memorial removes its files from storage", async ({ request }) => {
  const memorial = await (
    await request.post("/api/memorials", {
      data: { name: "Cleanup Check", dateOfDeath: "2024-01-15" },
    })
  ).json();
  memorialId = memorial.id;
  const base = `/api/memorials/${memorialId}/images`;

  const upload = await (
    await request.post(`${base}/upload-url`, {
      data: { fileName: "clip.mp4", contentType: "video/mp4" },
    })
  ).json();
  const put = await request.put(upload.uploadUrl, {
    headers: { "Content-Type": "video/mp4" },
    data: Buffer.from("not really a video"),
  });
  expect(put.ok()).toBe(true);

  const confirm = await request.post(`${base}/confirm`, {
    data: {
      imageId: upload.imageId,
      s3Key: upload.s3Key,
      albumId: upload.albumId,
      mediaType: "VIDEO",
    },
  });
  expect(confirm.status()).toBe(201);
  const { url } = await confirm.json();
  expect((await request.get(url)).status()).toBe(200);

  expect((await request.delete(`/api/memorials/${memorialId}`)).ok()).toBe(true);
  memorialId = "";
  // Files are removed after the response is sent
  await expect.poll(async () => (await request.get(url)).status()).toBe(404);
});
