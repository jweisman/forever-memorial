import { vi, describe, it, expect, beforeEach } from "vitest";

const { nextAuth } = vi.hoisted(() => ({ nextAuth: vi.fn(() => ({})) }));
vi.mock("next-auth", () => ({ default: nextAuth }));
vi.mock("next-auth/providers/google", () => ({ default: vi.fn() }));
vi.mock("next-auth/providers/nodemailer", () => ({ default: vi.fn() }));
vi.mock("@auth/prisma-adapter", () => ({ PrismaAdapter: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: vi.fn() } } }));

import { prisma } from "@/lib/prisma";
import "@/lib/auth";

const config = (nextAuth.mock.calls as unknown[][])[0][0] as {
  callbacks: { jwt: (args: unknown) => Promise<Record<string, unknown> | null> };
};
const findUnique = prisma.user.findUnique as unknown as ReturnType<typeof vi.fn>;

describe("jwt callback re-check", () => {
  beforeEach(() => findUnique.mockReset());
  const stale = () => ({ token: { id: "u", role: "ADMIN", checkedAt: 1 } });

  it("ends the session when the account was deleted", async () => {
    findUnique.mockResolvedValue(null);
    expect(await config.callbacks.jwt(stale())).toBeNull();
  });

  it("refreshes role and disabled from the database", async () => {
    findUnique.mockResolvedValue({ role: "USER", disabled: true });
    expect(await config.callbacks.jwt(stale())).toMatchObject({ role: "USER", disabled: true });
  });
});
