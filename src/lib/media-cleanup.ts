import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/prisma";
import { deleteS3Object, thumbKeyFromBase, fullKeyFromBase } from "@/lib/s3-helpers";

const DELETE_CONCURRENCY = 10;

type MediaRow = { s3Key: string; mediaType: string };

/** S3 objects behind a media row: videos have one, images have thumb + full. */
export function mediaObjectKeys({ s3Key, mediaType }: MediaRow): string[] {
  return mediaType === "VIDEO"
    ? [s3Key]
    : [thumbKeyFromBase(s3Key), fullKeyFromBase(s3Key)];
}

/**
 * S3 objects for a set of rows, limited to keys under `prefix`, so a bad row
 * can never cause another family's files to be deleted.
 */
export function ownedObjectKeys(rows: MediaRow[], prefix: string): string[] {
  return rows.flatMap(mediaObjectKeys).filter((key) => key.startsWith(prefix));
}

/**
 * Collect every S3 object belonging to the matching memorials. Call this before
 * deleting the rows: cascading deletes remove the only record of the keys.
 */
export async function collectMemorialObjectKeys(where: {
  id?: string;
  ownerId?: string;
}): Promise<string[]> {
  const media = { select: { s3Key: true, mediaType: true } } as const;
  const memorials = await prisma.memorial.findMany({
    where,
    select: {
      id: true,
      memorialPicture: true,
      albums: { select: { images: media } },
      eulogies: { select: { images: media } },
      memories: { select: { images: media } },
    },
  });

  return memorials.flatMap((memorial) => {
    const rows: MediaRow[] = [
      ...memorial.albums,
      ...memorial.eulogies,
      ...memorial.memories,
    ].flatMap((parent) => parent.images);
    if (memorial.memorialPicture) {
      rows.push({ s3Key: memorial.memorialPicture, mediaType: "IMAGE" });
    }
    return ownedObjectKeys(rows, `memorials/${memorial.id}/`);
  });
}

/** Collect S3 objects for memories a user submitted, on any memorial. */
export async function collectSubmittedMemoryObjectKeys(
  submitterId: string
): Promise<string[]> {
  const memories = await prisma.memory.findMany({
    where: { submitterId },
    select: {
      id: true,
      memorialId: true,
      images: { select: { s3Key: true, mediaType: true } },
    },
  });
  return memories.flatMap((memory) =>
    ownedObjectKeys(
      memory.images,
      `memorials/${memory.memorialId}/memories/${memory.id}/`
    )
  );
}

/** Delete S3 objects. Never throws; failures are reported to Sentry. */
export async function deleteObjects(keys: string[]): Promise<void> {
  const unique = [...new Set(keys)];
  for (let i = 0; i < unique.length; i += DELETE_CONCURRENCY) {
    const results = await Promise.allSettled(
      unique.slice(i, i + DELETE_CONCURRENCY).map((key) => deleteS3Object(key))
    );
    for (const result of results) {
      if (result.status === "rejected") Sentry.captureException(result.reason);
    }
  }
}
