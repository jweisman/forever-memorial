import { vi, describe, it, expect, beforeEach } from "vitest";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    memory: { findUnique: vi.fn() },
    memoryImage: { count: vi.fn(), create: vi.fn() },
  },
}));
vi.mock("@/lib/admin", () => ({ isUserDisabled: vi.fn() }));
vi.mock("@/lib/s3", () => ({ s3: {}, S3_BUCKET: "test" }));
vi.mock("@/lib/s3-helpers", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/s3-helpers")>()),
  generateViewUrl: vi.fn(),
  generateUploadUrl: vi.fn(),
  createMultipartUpload: vi.fn(),
  generatePartUploadUrl: vi.fn(),
  completeMultipartUpload: vi.fn(),
}));

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isUserDisabled } from "@/lib/admin";
import { POST as uploadUrl } from "../upload-url/route";
import { POST as confirm } from "../confirm/route";
import { POST as multipartStart } from "../../multipart-upload/route";
import { POST as multipartComplete } from "../../multipart-upload/complete/route";

const m = (fn: unknown) => fn as ReturnType<typeof vi.fn>;
const PREFIX = "memorials/mem-1/memories/memory-1";

const routes = [
  ["upload-url", uploadUrl, { fileName: "a.jpg", contentType: "image/jpeg" }, 200],
  ["confirm", confirm, { imageId: "img-1", s3Key: `${PREFIX}/img-1.jpg` }, 201],
  [
    "multipart start",
    multipartStart,
    { fileName: "a.mp4", contentType: "video/mp4", fileSize: 1000 },
    200,
  ],
  [
    "multipart complete",
    multipartComplete,
    { uploadId: "u", imageId: "img-1", s3Key: `${PREFIX}/img-1.mp4`, parts: [] },
    201,
  ],
] as const;

type Handler = (
  request: Request,
  context: { params: Promise<{ id: string; memoryId: string }> }
) => Promise<Response>;

function call(handler: Handler, body: unknown) {
  return handler(
    new Request("http://localhost", { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ id: "mem-1", memoryId: "memory-1" }) }
  );
}

function setup(userId: string, status: string) {
  vi.mocked(auth).mockResolvedValue({ user: { id: userId } } as never);
  m(prisma.memory.findUnique).mockResolvedValue({
    id: "memory-1",
    memorialId: "mem-1",
    submitterId: "submitter",
    status,
    memorial: { ownerId: "owner" },
  });
}

describe("adding media to a memory", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(isUserDisabled).mockResolvedValue(false);
    m(prisma.memoryImage.count).mockResolvedValue(0);
    m(prisma.memoryImage.create).mockResolvedValue({ id: "img-1" });
  });

  describe.each(routes)("%s", (_name, handler, body, success) => {
    it.each(["PENDING", "RETURNED"])("allows the submitter while %s", async (status) => {
      setup("submitter", status);
      expect((await call(handler, body)).status).toBe(success);
    });

    it.each(["ACCEPTED", "IGNORED"])("blocks the submitter once %s", async (status) => {
      setup("submitter", status);
      expect((await call(handler, body)).status).toBe(403);
    });

    it("allows the owner after acceptance", async () => {
      setup("owner", "ACCEPTED");
      expect((await call(handler, body)).status).toBe(success);
    });

    it("blocks other users", async () => {
      setup("stranger", "PENDING");
      expect((await call(handler, body)).status).toBe(403);
    });
  });

  it.each([
    "memorials/mem-2/images/victim.mp4",
    "memorials/mem-1/memories/memory-2/img-1.jpg",
    `${PREFIX}/other.jpg`,
  ])("confirm rejects a key the server did not issue: %s", async (s3Key) => {
    setup("submitter", "PENDING");
    const res = await call(confirm, { imageId: "img-1", s3Key, mediaType: "VIDEO" });
    expect(res.status).toBe(400);
    expect(m(prisma.memoryImage.create)).not.toHaveBeenCalled();
  });
});
