import { vi, describe, it, expect, beforeEach } from "vitest";

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { memorial: { findMany: vi.fn() }, memory: { findMany: vi.fn() } },
}));
vi.mock("@/lib/s3", () => ({ s3: {}, S3_BUCKET: "test" }));
vi.mock("@/lib/s3-helpers", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/s3-helpers")>()),
  deleteS3Object: vi.fn(),
}));

import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/prisma";
import { deleteS3Object } from "@/lib/s3-helpers";
import {
  collectMemorialObjectKeys,
  collectSubmittedMemoryObjectKeys,
  deleteObjects,
} from "@/lib/media-cleanup";

const m = (fn: unknown) => fn as ReturnType<typeof vi.fn>;
const video = (s3Key: string) => ({ images: [{ s3Key, mediaType: "VIDEO" }] });

describe("media cleanup", () => {
  beforeEach(() => vi.resetAllMocks());

  it("collects every kind of memorial media and skips foreign keys", async () => {
    m(prisma.memorial.findMany).mockResolvedValue([
      {
        id: "m1",
        memorialPicture: "memorials/m1/memorial-picture.jpg",
        albums: [video("memorials/m1/images/a.mp4"), video("memorials/m2/images/x.mp4")],
        eulogies: [video("memorials/m1/eulogies/e/b.mp4")],
        memories: [video("memorials/m1/memories/y/c.mp4")],
      },
    ]);
    expect(await collectMemorialObjectKeys({ id: "m1" })).toEqual([
      "memorials/m1/images/a.mp4",
      "memorials/m1/eulogies/e/b.mp4",
      "memorials/m1/memories/y/c.mp4",
      "memorials/m1/memorial-picture_thumb.webp",
      "memorials/m1/memorial-picture_full.webp",
    ]);
  });

  it("limits submitted-memory keys to that memory", async () => {
    m(prisma.memory.findMany).mockResolvedValue([
      { id: "y", memorialId: "m1", ...video("memorials/m1/memories/y/c.mp4") },
      { id: "z", memorialId: "m1", ...video("memorials/m1/images/a.mp4") },
    ]);
    expect(await collectSubmittedMemoryObjectKeys("u")).toEqual([
      "memorials/m1/memories/y/c.mp4",
    ]);
  });

  it("keeps going after a failure and reports it", async () => {
    m(deleteS3Object).mockRejectedValueOnce(new Error("S3 down")).mockResolvedValue(undefined);
    await deleteObjects(Array.from({ length: 12 }, (_, i) => `k${i}`));
    expect(deleteS3Object).toHaveBeenCalledTimes(12);
    expect(Sentry.captureException).toHaveBeenCalledTimes(1);
  });
});
