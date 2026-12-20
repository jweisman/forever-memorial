import { NextResponse, after } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isUserDisabled } from "@/lib/admin";
import { withHandler } from "@/lib/api-error";
import {
  collectMemorialObjectKeys,
  collectSubmittedMemoryObjectKeys,
  deleteObjects,
} from "@/lib/media-cleanup";

export const DELETE = withHandler(async () => {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (await isUserDisabled(session.user.id)) {
    return NextResponse.json({ error: "Account disabled" }, { status: 403 });
  }

  const objectKeys = (
    await Promise.all([
      collectMemorialObjectKeys({ ownerId: session.user.id }),
      collectSubmittedMemoryObjectKeys(session.user.id),
    ])
  ).flat();

  // Cascade delete handles memorials, albums, images, eulogies, memories
  await prisma.user.delete({
    where: { id: session.user.id },
  });

  after(() => deleteObjects(objectKeys));

  return NextResponse.json({ success: true });
});
