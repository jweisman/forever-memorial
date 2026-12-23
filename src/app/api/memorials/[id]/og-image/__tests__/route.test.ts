import { vi, describe, it, expect, beforeEach } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: { memorial: { findUnique: vi.fn() } } }));
vi.mock("@/lib/s3", () => ({ s3: { send: vi.fn() }, S3_BUCKET: "test-bucket" }));

const pipeline = {
  rotate: vi.fn(),
  resize: vi.fn(),
  flatten: vi.fn(),
  jpeg: vi.fn(),
  toBuffer: vi.fn(),
};
vi.mock("sharp", () => ({ default: vi.fn(() => pipeline) }));

import { prisma } from "@/lib/prisma";
import { s3 } from "@/lib/s3";
import sharp from "sharp";
import { GET } from "../route";

const m = (fn: unknown) => fn as ReturnType<typeof vi.fn>;
const MEMORIAL_ID = "mem-001";
const makeParams = () => ({ params: Promise.resolve({ id: MEMORIAL_ID }) });
const request = () => new Request(`http://localhost/api/memorials/${MEMORIAL_ID}/og-image`);

beforeEach(() => {
  vi.resetAllMocks();
  for (const step of ["rotate", "resize", "flatten", "jpeg"] as const) {
    pipeline[step].mockReturnValue(pipeline);
  }
  pipeline.toBuffer.mockResolvedValue(Buffer.from("jpeg-bytes"));
  vi.mocked(sharp).mockReturnValue(pipeline as never);
  m(prisma.memorial.findUnique).mockResolvedValue({
    disabled: false,
    memorialPicture: "memorials/mem-001/picture/abc.jpg",
  });
  m(s3.send).mockResolvedValue({
    Body: { transformToByteArray: () => Promise.resolve(new Uint8Array([1, 2, 3])) },
  });
});

describe("GET /api/memorials/[id]/og-image", () => {
  it("returns 404 when the memorial does not exist", async () => {
    m(prisma.memorial.findUnique).mockResolvedValue(null);
    expect((await GET(request(), makeParams())).status).toBe(404);
  });

  it("returns 404 when the memorial is disabled", async () => {
    m(prisma.memorial.findUnique).mockResolvedValue({ disabled: true, memorialPicture: "k.jpg" });
    const res = await GET(request(), makeParams());
    expect(res.status).toBe(404);
    expect(m(s3.send)).not.toHaveBeenCalled();
  });

  it("returns 404 when the memorial has no photo", async () => {
    m(prisma.memorial.findUnique).mockResolvedValue({ disabled: false, memorialPicture: null });
    expect((await GET(request(), makeParams())).status).toBe(404);
  });

  it("returns 404 when the photo is missing from S3", async () => {
    m(s3.send).mockRejectedValue(Object.assign(new Error("NoSuchKey"), { name: "NoSuchKey" }));
    expect((await GET(request(), makeParams())).status).toBe(404);
  });

  it("reads the full-size variant of the stored photo", async () => {
    await GET(request(), makeParams());
    const command = m(s3.send).mock.calls[0][0];
    expect(command.input).toEqual({
      Bucket: "test-bucket",
      Key: "memorials/mem-001/picture/abc_full.webp",
    });
  });

  it("serves a cacheable 1200x630 JPEG that shows the whole photo", async () => {
    const res = await GET(request(), makeParams());
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    expect(res.headers.get("Cache-Control")).toContain("max-age=86400");
    expect(pipeline.resize).toHaveBeenCalledWith(1200, 630, expect.objectContaining({ fit: "contain" }));
    expect(Buffer.from(await res.arrayBuffer()).toString()).toBe("jpeg-bytes");
  });
});
