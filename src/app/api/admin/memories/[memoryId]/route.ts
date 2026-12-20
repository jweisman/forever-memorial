import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { prisma } from "@/lib/prisma";
import { withHandler } from "@/lib/api-error";
import { deleteObjects, ownedObjectKeys } from "@/lib/media-cleanup";

export const DELETE = withHandler(async (
  _request: Request,
  { params }: { params: Promise<{ memoryId: string }> }
) => {
  const { error } = await requireAdmin();
  if (error) return error;
  const { memoryId } = await params;

  const memory = await prisma.memory.findUnique({
    where: { id: memoryId },
    include: { images: true },
  });
  if (!memory) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await deleteObjects(
    ownedObjectKeys(memory.images, `memorials/${memory.memorialId}/`)
  );

  await prisma.memory.delete({ where: { id: memoryId } });

  return NextResponse.json({ success: true });
});
