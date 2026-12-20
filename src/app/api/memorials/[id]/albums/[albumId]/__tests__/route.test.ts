import { vi, describe, it, expect, beforeEach } from "vitest";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    memorial: { findUnique: vi.fn() },
    album: { findUnique: vi.fn(), delete: vi.fn() },
  },
}));
vi.mock("@/lib/admin", () => ({ isUserDisabled: vi.fn() }));
vi.mock("@/lib/s3", () => ({ s3: {}, S3_BUCKET: "test" }));
vi.mock("@/lib/s3-helpers", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/s3-helpers")>()),
  deleteS3Object: vi.fn(),
}));
vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, after: vi.fn() };
});

import { after } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isUserDisabled } from "@/lib/admin";
import { deleteS3Object } from "@/lib/s3-helpers";
import { DELETE } from "../route";

const m = (fn: unknown) => fn as ReturnType<typeof vi.fn>;
const del = () =>
  DELETE(new Request("http://localhost", { method: "DELETE" }), {
    params: Promise.resolve({ id: "mem-1", albumId: "album-1" }),
  });

describe("DELETE /api/memorials/[id]/albums/[albumId]", () => {
  let background: Promise<unknown>[];

  beforeEach(() => {
    vi.resetAllMocks();
    background = [];
    m(after).mockImplementation((fn: () => Promise<unknown>) => background.push(fn()));
    vi.mocked(auth).mockResolvedValue({ user: { id: "owner" } } as never);
    vi.mocked(isUserDisabled).mockResolvedValue(false);
    m(prisma.memorial.findUnique).mockResolvedValue({ ownerId: "owner" });
  });

  it("returns 404 and deletes nothing when the album belongs to another memorial", async () => {
    m(prisma.album.findUnique).mockResolvedValue({ memorialId: "mem-2", images: [] });
    const res = await del();
    expect(res.status).toBe(404);
    expect(m(prisma.album.delete)).not.toHaveBeenCalled();
    expect(deleteS3Object).not.toHaveBeenCalled();
  });

  it("deletes the album with its image variants and videos, but no foreign keys", async () => {
    m(prisma.album.findUnique).mockResolvedValue({
      memorialId: "mem-1",
      images: [
        { s3Key: "memorials/mem-1/images/a.jpg", mediaType: "IMAGE" },
        { s3Key: "memorials/mem-1/images/b.mp4", mediaType: "VIDEO" },
        { s3Key: "memorials/mem-2/images/c.mp4", mediaType: "VIDEO" },
      ],
    });
    const res = await del();
    await Promise.all(background);
    expect(res.status).toBe(200);
    expect(m(prisma.album.delete)).toHaveBeenCalledWith({ where: { id: "album-1" } });
    expect(m(deleteS3Object).mock.calls.flat()).toEqual([
      "memorials/mem-1/images/a_thumb.webp",
      "memorials/mem-1/images/a_full.webp",
      "memorials/mem-1/images/b.mp4",
    ]);
  });
});
