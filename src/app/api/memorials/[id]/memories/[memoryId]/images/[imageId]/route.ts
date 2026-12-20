import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isUserDisabled } from "@/lib/admin";
import { withHandler } from "@/lib/api-error";
import { deleteObjects, ownedObjectKeys } from "@/lib/media-cleanup";

type Params = { id: string; memoryId: string; imageId: string };

export const DELETE = withHandler(async (
  _request: Request,
  { params }: { params: Promise<Params> }
) => {
  const { id, memoryId, imageId } = await params;
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (await isUserDisabled(session.user.id)) {
    return NextResponse.json({ error: "Account disabled" }, { status: 403 });
  }

  const memory = await prisma.memory.findUnique({
    where: { id: memoryId },
    include: { memorial: { select: { ownerId: true } } },
  });

  if (!memory || memory.memorialId !== id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (
    memory.submitterId !== session.user.id &&
    memory.memorial.ownerId !== session.user.id
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const image = await prisma.memoryImage.findUnique({
    where: { id: imageId },
  });

  if (!image || image.memoryId !== memoryId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await deleteObjects(ownedObjectKeys([image], `memorials/${id}/`));

  await prisma.memoryImage.delete({ where: { id: imageId } });

  return NextResponse.json({ success: true });
});
