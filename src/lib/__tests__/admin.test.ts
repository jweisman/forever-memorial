import { vi, describe, it, expect, beforeEach } from "vitest";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: vi.fn() } } }));

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isUserDisabled, requireAdmin } from "@/lib/admin";

const m = (fn: unknown) => fn as ReturnType<typeof vi.fn>;

describe("requireAdmin", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    // The JWT always claims ADMIN; the database must have the final say.
    vi.mocked(auth).mockResolvedValue({ user: { id: "u", role: "ADMIN" } } as never);
  });

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(auth).mockResolvedValue(null as never);
    expect((await requireAdmin()).error?.status).toBe(401);
  });

  it("allows an enabled admin", async () => {
    m(prisma.user.findUnique).mockResolvedValue({ role: "ADMIN", disabled: false });
    expect((await requireAdmin()).session?.user.id).toBe("u");
  });

  it.each([
    ["deleted", null],
    ["disabled", { role: "ADMIN", disabled: true }],
    ["demoted", { role: "USER", disabled: false }],
  ])("rejects a %s admin", async (_label, user) => {
    m(prisma.user.findUnique).mockResolvedValue(user);
    expect((await requireAdmin()).error?.status).toBe(403);
  });
});

describe("isUserDisabled", () => {
  it("treats a deleted account as disabled", async () => {
    m(prisma.user.findUnique).mockResolvedValue(null);
    expect(await isUserDisabled("u")).toBe(true);
  });
});
