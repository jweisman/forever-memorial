import { NextResponse, after } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isUserDisabled } from "@/lib/admin";
import { withHandler } from "@/lib/api-error";
import { deleteObjects, ownedObjectKeys } from "@/lib/media-cleanup";

export const PATCH = withHandler(async (
  request: Request,
  { params }: { params: Promise<{ id: string; albumId: string }> }
) => {
  const { id, albumId } = await params;
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (await isUserDisabled(session.user.id)) {
    return NextResponse.json({ error: "Account disabled" }, { status: 403 });
  }

  const memorial = await prisma.memorial.findUnique({
    where: { id },
    select: { ownerId: true },
  });

  if (!memorial || memorial.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const album = await prisma.album.findUnique({
    where: { id: albumId },
    select: { memorialId: true },
  });

  if (!album || album.memorialId !== id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await request.json();
  const name = typeof body.name === "string" ? body.name.trim() : "";

  if (!name) {
    return NextResponse.json(
      { error: "Album name is required" },
      { status: 400 }
    );
  }

  const updated = await prisma.album.update({
    where: { id: albumId },
    data: { name },
  });

  return NextResponse.json(updated);
});

export const DELETE = withHandler(async (
  _request: Request,
  { params }: { params: Promise<{ id: string; albumId: string }> }
) => {
  const { id, albumId } = await params;
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (await isUserDisabled(session.user.id)) {
    return NextResponse.json({ error: "Account disabled" }, { status: 403 });
  }

  const memorial = await prisma.memorial.findUnique({
    where: { id },
    select: { ownerId: true },
  });

  if (!memorial || memorial.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const album = await prisma.album.findUnique({
    where: { id: albumId },
    select: {
      memorialId: true,
      images: { select: { s3Key: true, mediaType: true } },
    },
  });

  if (!album || album.memorialId !== id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Cascade delete handles images in DB
  await prisma.album.delete({ where: { id: albumId } });

  const objectKeys = ownedObjectKeys(album.images, `memorials/${id}/`);
  after(() => deleteObjects(objectKeys));

  return NextResponse.json({ success: true });
});
