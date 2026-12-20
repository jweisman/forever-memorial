import { vi, describe, it, expect, beforeEach } from "vitest";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    memorial: { findUnique: vi.fn() },
    eulogy: { findUnique: vi.fn(), delete: vi.fn() },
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

describe("DELETE /api/memorials/[id]/eulogies/[eulogyId]", () => {
  beforeEach(() => vi.resetAllMocks());

  it("deletes the eulogy's stored files", async () => {
    const background: Promise<unknown>[] = [];
    m(after).mockImplementation((fn: () => Promise<unknown>) => background.push(fn()));
    vi.mocked(auth).mockResolvedValue({ user: { id: "owner" } } as never);
    vi.mocked(isUserDisabled).mockResolvedValue(false);
    m(prisma.memorial.findUnique).mockResolvedValue({ ownerId: "owner" });
    m(prisma.eulogy.findUnique).mockResolvedValue({
      memorialId: "mem-1",
      images: [{ s3Key: "memorials/mem-1/eulogies/e/v.mp4", mediaType: "VIDEO" }],
    });

    const res = await DELETE(new Request("http://localhost", { method: "DELETE" }), {
      params: Promise.resolve({ id: "mem-1", eulogyId: "e" }),
    });
    await Promise.all(background);

    expect(res.status).toBe(200);
    expect(m(prisma.eulogy.delete)).toHaveBeenCalled();
    expect(deleteS3Object).toHaveBeenCalledWith("memorials/mem-1/eulogies/e/v.mp4");
  });
});
