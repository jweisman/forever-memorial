import { NextResponse, after } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isUserDisabled } from "@/lib/admin";
import { withHandler } from "@/lib/api-error";
import { deleteObjects, ownedObjectKeys } from "@/lib/media-cleanup";

async function verifyOwnership(memorialId: string, userId: string) {
  const memorial = await prisma.memorial.findUnique({
    where: { id: memorialId },
    select: { ownerId: true },
  });
  return memorial?.ownerId === userId;
}

export const PATCH = withHandler(async (
  request: Request,
  { params }: { params: Promise<{ id: string; eulogyId: string }> }
) => {
  const { id, eulogyId } = await params;
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (await isUserDisabled(session.user.id)) {
    return NextResponse.json({ error: "Account disabled" }, { status: 403 });
  }

  if (!(await verifyOwnership(id, session.user.id))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const eulogy = await prisma.eulogy.findUnique({
    where: { id: eulogyId },
    select: { memorialId: true },
  });

  if (!eulogy || eulogy.memorialId !== id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await request.json();
  const data: Record<string, unknown> = {};

  if (body.text !== undefined) {
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text) {
      return NextResponse.json(
        { error: "Eulogy text is required" },
        { status: 400 }
      );
    }
    data.text = text;
  }

  if (body.deliveredBy !== undefined) {
    const deliveredBy =
      typeof body.deliveredBy === "string" ? body.deliveredBy.trim() : "";
    if (!deliveredBy) {
      return NextResponse.json(
        { error: "Delivered by is required" },
        { status: 400 }
      );
    }
    data.deliveredBy = deliveredBy;
  }

  if (body.relation !== undefined) {
    data.relation = body.relation?.trim() || null;
  }

  const updated = await prisma.eulogy.update({
    where: { id: eulogyId },
    data,
  });

  return NextResponse.json(updated);
});

export const DELETE = withHandler(async (
  _request: Request,
  { params }: { params: Promise<{ id: string; eulogyId: string }> }
) => {
  const { id, eulogyId } = await params;
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (await isUserDisabled(session.user.id)) {
    return NextResponse.json({ error: "Account disabled" }, { status: 403 });
  }

  if (!(await verifyOwnership(id, session.user.id))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const eulogy = await prisma.eulogy.findUnique({
    where: { id: eulogyId },
    select: {
      memorialId: true,
      images: { select: { s3Key: true, mediaType: true } },
    },
  });

  if (!eulogy || eulogy.memorialId !== id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await prisma.eulogy.delete({ where: { id: eulogyId } });

  const objectKeys = ownedObjectKeys(eulogy.images, `memorials/${id}/`);
  after(() => deleteObjects(objectKeys));

  return NextResponse.json({ success: true });
});
