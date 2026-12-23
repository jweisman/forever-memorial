import { NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import { s3, S3_BUCKET } from "@/lib/s3";
import { fullKeyFromBase } from "@/lib/s3-helpers";
import { withHandler } from "@/lib/api-error";
import { OG_WIDTH, OG_HEIGHT } from "@/lib/og-image";

// Link-preview image (og:image) for a memorial. It must stay at a permanent
// URL: WhatsApp, iMessage and Facebook fetch and cache previews long after a
// presigned S3 URL would have expired. Stored photos are WebP, which not every
// app previews, so it is served as a 1200×630 JPEG with the whole photo shown
// on the site's warm background (portraits are not cropped).
const BACKGROUND = "#F5F0E8";

type Params = { id: string };

export const GET = withHandler(async (
  _request: Request,
  { params }: { params: Promise<Params> }
) => {
  const { id } = await params;

  const memorial = await prisma.memorial.findUnique({
    where: { id },
    select: { disabled: true, memorialPicture: true },
  });
  if (!memorial || memorial.disabled || !memorial.memorialPicture) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let source: Uint8Array;
  try {
    const object = await s3.send(
      new GetObjectCommand({ Bucket: S3_BUCKET, Key: fullKeyFromBase(memorial.memorialPicture) })
    );
    if (!object.Body) throw new Error("Empty body");
    source = await object.Body.transformToByteArray();
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const jpeg = await sharp(source)
    .rotate()
    .resize(OG_WIDTH, OG_HEIGHT, { fit: "contain", background: BACKGROUND })
    .flatten({ background: BACKGROUND })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();

  return new Response(new Uint8Array(jpeg), {
    headers: {
      "Content-Type": "image/jpeg",
      // The page links here with ?v=<updatedAt>, so a new photo gets a new URL.
      "Cache-Control": "public, max-age=86400, s-maxage=86400",
    },
  });
});
