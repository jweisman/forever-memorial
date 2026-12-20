import { vi, describe, it, expect, beforeEach } from "vitest";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isUserDisabled } from "@/lib/admin";
import { buildSlug } from "@/lib/slug";
import { generateViewUrl } from "@/lib/s3-helpers";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    memorial: { findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() },
  },
}));
vi.mock("@/lib/admin", () => ({ isUserDisabled: vi.fn() }));
vi.mock("@/lib/slug", () => ({
  buildSlug: vi.fn().mockReturnValue("memorial-001-jane-doe"),
}));
vi.mock("@/lib/s3-helpers", () => ({
  generateViewUrl: vi.fn().mockResolvedValue("https://s3.example.com/view"),
  thumbKeyFromBase: vi.fn((key: string) => key.replace(/\.\w+$/, "_thumb.webp")),
}));

vi.mock("@/lib/media-cleanup", () => ({
  collectMemorialObjectKeys: vi.fn(),
  deleteObjects: vi.fn(),
}));
vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, after: vi.fn((fn: () => unknown) => fn()) };
});

import { collectMemorialObjectKeys, deleteObjects } from "@/lib/media-cleanup";
import { after } from "next/server";
import { GET, PATCH, DELETE } from "../route";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const OWNER_ID = "owner-001";
const OTHER_ID = "other-001";
const MEMORIAL_ID = "memorial-001";

const m = (fn: unknown) => fn as ReturnType<typeof vi.fn>;

function makeSession(userId: string) {
  return { user: { id: userId } };
}

const mockMemorial = {
  id: MEMORIAL_ID,
  ownerId: OWNER_ID,
  name: "Jane Doe",
  slug: "memorial-001-jane-doe",
  disabled: false,
  memorialPicture: null,
  eulogies: [],
  owner: { id: OWNER_ID, name: "Jane Doe Owner" },
};

function makeGetRequest() {
  return new Request(`http://localhost/api/memorials/${MEMORIAL_ID}`);
}

function makePatchRequest(body: Record<string, unknown> = {}) {
  return new Request(`http://localhost/api/memorials/${MEMORIAL_ID}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeDeleteRequest() {
  return new Request(`http://localhost/api/memorials/${MEMORIAL_ID}`, {
    method: "DELETE",
  });
}

function makeParams() {
  return { params: Promise.resolve({ id: MEMORIAL_ID }) };
}

// ---------------------------------------------------------------------------
// GET tests
// ---------------------------------------------------------------------------

describe("GET /api/memorials/[id]", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(generateViewUrl).mockResolvedValue("https://s3.example.com/view");
    m(prisma.memorial.findUnique).mockResolvedValue(mockMemorial);
  });

  it("returns 404 when memorial is not found", async () => {
    m(prisma.memorial.findUnique).mockResolvedValue(null);
    const res = await GET(makeGetRequest(), makeParams());
    expect(res.status).toBe(404);
  });

  it("returns 404 when memorial is disabled", async () => {
    m(prisma.memorial.findUnique).mockResolvedValue({ ...mockMemorial, disabled: true });
    const res = await GET(makeGetRequest(), makeParams());
    expect(res.status).toBe(404);
  });

  it("returns 200 with memorial data when found and enabled", async () => {
    const res = await GET(makeGetRequest(), makeParams());
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.id).toBe(MEMORIAL_ID);
    expect(data.name).toBe("Jane Doe");
  });

  it("resolves memorialPicture to a presigned URL when present", async () => {
    m(prisma.memorial.findUnique).mockResolvedValue({
      ...mockMemorial,
      memorialPicture: "memorials/memorial-001/picture_full.webp",
    });
    const res = await GET(makeGetRequest(), makeParams());
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.memorialPicture).toBe("https://s3.example.com/view");
  });

  it("returns null memorialPicture when not set", async () => {
    const res = await GET(makeGetRequest(), makeParams());
    const data = await res.json();
    expect(data.memorialPicture).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// PATCH tests
// ---------------------------------------------------------------------------

describe("PATCH /api/memorials/[id]", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(auth).mockResolvedValue(makeSession(OWNER_ID) as never);
    vi.mocked(isUserDisabled).mockResolvedValue(false);
    vi.mocked(buildSlug).mockReturnValue("memorial-001-jane-doe");
    m(prisma.memorial.findUnique).mockResolvedValue({ ownerId: OWNER_ID, name: "Jane Doe" });
    m(prisma.memorial.update).mockResolvedValue(mockMemorial);
  });

  // --- Auth & guard ---

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(auth).mockResolvedValue(null as never);
    const res = await PATCH(makePatchRequest({ name: "New Name" }), makeParams());
    expect(res.status).toBe(401);
  });

  it("returns 403 when user is disabled", async () => {
    vi.mocked(isUserDisabled).mockResolvedValue(true);
    const res = await PATCH(makePatchRequest({ name: "New Name" }), makeParams());
    expect(res.status).toBe(403);
  });

  it("returns 404 when memorial not found", async () => {
    m(prisma.memorial.findUnique).mockResolvedValue(null);
    const res = await PATCH(makePatchRequest({ name: "New Name" }), makeParams());
    expect(res.status).toBe(404);
  });

  it("returns 403 when user is not the memorial owner", async () => {
    vi.mocked(auth).mockResolvedValue(makeSession(OTHER_ID) as never);
    const res = await PATCH(makePatchRequest({ name: "New Name" }), makeParams());
    expect(res.status).toBe(403);
  });

  // --- Input validation ---

  it("returns 400 when name is an empty string", async () => {
    const res = await PATCH(makePatchRequest({ name: "" }), makeParams());
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toMatch(/name/i);
  });

  it("returns 400 when name is blank whitespace", async () => {
    const res = await PATCH(makePatchRequest({ name: "   " }), makeParams());
    expect(res.status).toBe(400);
  });

  it("returns 400 when name exceeds 200 characters", async () => {
    const res = await PATCH(makePatchRequest({ name: "a".repeat(201) }), makeParams());
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toMatch(/200/);
  });

  it("returns 400 when dateOfDeath is an invalid date string", async () => {
    const res = await PATCH(makePatchRequest({ dateOfDeath: "not-a-date" }), makeParams());
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toMatch(/date of death/i);
  });

  it("returns 400 when birthday is an invalid date string", async () => {
    const res = await PATCH(makePatchRequest({ birthday: "not-a-date" }), makeParams());
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toMatch(/birthday/i);
  });

  // --- Happy path ---

  it("returns 200 on a valid PATCH", async () => {
    const res = await PATCH(makePatchRequest({ lifeStory: "A great life." }), makeParams());
    expect(res.status).toBe(200);
  });

  it("regenerates the slug when name is changed", async () => {
    await PATCH(makePatchRequest({ name: "Jane Smith" }), makeParams());
    expect(vi.mocked(buildSlug)).toHaveBeenCalledWith(MEMORIAL_ID, "Jane Smith");
    expect(m(prisma.memorial.update)).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ slug: "memorial-001-jane-doe" }),
      })
    );
  });

  it("sets deathAfterSunset to true when provided", async () => {
    await PATCH(makePatchRequest({ deathAfterSunset: true }), makeParams());
    expect(m(prisma.memorial.update)).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ deathAfterSunset: true }),
      })
    );
  });

  it("sets birthday to null when birthday is falsy", async () => {
    await PATCH(makePatchRequest({ birthday: "" }), makeParams());
    expect(m(prisma.memorial.update)).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ birthday: null }),
      })
    );
  });

  it("sets dateOfDeath when a valid date string is provided", async () => {
    await PATCH(makePatchRequest({ dateOfDeath: "2023-01-15" }), makeParams());
    expect(m(prisma.memorial.update)).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ dateOfDeath: new Date("2023-01-15") }),
      })
    );
  });

  it("sets birthday when a valid truthy date string is provided", async () => {
    await PATCH(makePatchRequest({ birthday: "1945-06-20" }), makeParams());
    expect(m(prisma.memorial.update)).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ birthday: new Date("1945-06-20") }),
      })
    );
  });

  it("sets placeOfDeath, funeralInfo, and survivedBy when provided", async () => {
    await PATCH(
      makePatchRequest({
        placeOfDeath: "Chicago",
        funeralInfo: "Private ceremony",
        survivedBy: "Her family",
      }),
      makeParams()
    );
    expect(m(prisma.memorial.update)).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          placeOfDeath: "Chicago",
          funeralInfo: "Private ceremony",
          survivedBy: "Her family",
        }),
      })
    );
  });

  it("sets placeOfDeath to null when an empty string is provided", async () => {
    await PATCH(makePatchRequest({ placeOfDeath: "" }), makeParams());
    expect(m(prisma.memorial.update)).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ placeOfDeath: null }),
      })
    );
  });

  it("sets projects when provided", async () => {
    await PATCH(makePatchRequest({ projects: "Memorial fund at example.org" }), makeParams());
    expect(m(prisma.memorial.update)).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ projects: "Memorial fund at example.org" }),
      })
    );
  });

  it("sets projects to null when an empty string is provided", async () => {
    await PATCH(makePatchRequest({ projects: "" }), makeParams());
    expect(m(prisma.memorial.update)).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ projects: null }),
      })
    );
  });

  // --- lifeStory sanitization ---

  it("saves plain-text lifeStory unchanged", async () => {
    await PATCH(makePatchRequest({ lifeStory: "A great life." }), makeParams());
    expect(m(prisma.memorial.update)).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ lifeStory: "A great life." }),
      })
    );
  });

  it("saves allowed rich-text tags in lifeStory", async () => {
    const html = "<h2>Early life</h2><p>Born in <strong>Chicago</strong>.</p><h3>Career</h3><p><em>Dedicated</em> engineer.</p>";
    await PATCH(makePatchRequest({ lifeStory: html }), makeParams());
    expect(m(prisma.memorial.update)).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ lifeStory: html }),
      })
    );
  });

  it("strips disallowed tags from lifeStory", async () => {
    await PATCH(makePatchRequest({ lifeStory: "<p>Safe</p><script>alert(1)</script>" }), makeParams());
    expect(m(prisma.memorial.update)).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ lifeStory: "<p>Safe</p>" }),
      })
    );
  });

  it("strips disallowed attributes from lifeStory", async () => {
    await PATCH(makePatchRequest({ lifeStory: "<p onclick=\"alert(1)\">Text</p>" }), makeParams());
    const call = m(prisma.memorial.update).mock.calls[0][0];
    expect(call.data.lifeStory).not.toContain("onclick");
    expect(call.data.lifeStory).toContain("Text");
  });

  it("sets lifeStory to null when empty", async () => {
    await PATCH(makePatchRequest({ lifeStory: "" }), makeParams());
    expect(m(prisma.memorial.update)).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ lifeStory: null }),
      })
    );
  });
});

// ---------------------------------------------------------------------------
// DELETE tests
// ---------------------------------------------------------------------------

describe("DELETE /api/memorials/[id]", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(auth).mockResolvedValue(makeSession(OWNER_ID) as never);
    vi.mocked(isUserDisabled).mockResolvedValue(false);
    m(prisma.memorial.findUnique).mockResolvedValue({ ownerId: OWNER_ID });
    m(prisma.memorial.delete).mockResolvedValue({});
    m(after).mockImplementation((fn: () => unknown) => fn());
    vi.mocked(collectMemorialObjectKeys).mockResolvedValue(["memorials/memorial-001/a.webp"]);
  });

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(auth).mockResolvedValue(null as never);
    const res = await DELETE(makeDeleteRequest(), makeParams());
    expect(res.status).toBe(401);
  });

  it("returns 403 when user is disabled", async () => {
    vi.mocked(isUserDisabled).mockResolvedValue(true);
    const res = await DELETE(makeDeleteRequest(), makeParams());
    expect(res.status).toBe(403);
  });

  it("returns 404 when memorial not found", async () => {
    m(prisma.memorial.findUnique).mockResolvedValue(null);
    const res = await DELETE(makeDeleteRequest(), makeParams());
    expect(res.status).toBe(404);
  });

  it("returns 403 when user is not the memorial owner", async () => {
    vi.mocked(auth).mockResolvedValue(makeSession(OTHER_ID) as never);
    const res = await DELETE(makeDeleteRequest(), makeParams());
    expect(res.status).toBe(403);
  });

  it("returns 200 with success: true when owner deletes", async () => {
    const res = await DELETE(makeDeleteRequest(), makeParams());
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
  });

  it("deletes the memorial's stored files", async () => {
    await DELETE(makeDeleteRequest(), makeParams());
    expect(collectMemorialObjectKeys).toHaveBeenCalledWith({ id: MEMORIAL_ID });
    expect(deleteObjects).toHaveBeenCalledWith(["memorials/memorial-001/a.webp"]);
  });
});
