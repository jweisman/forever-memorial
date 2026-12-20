import { thumbKeyFromBase, fullKeyFromBase, generateViewUrl } from "@/lib/s3-helpers";

/**
 * Whether a user may attach media to a memory. Submitters may only do so before
 * the owner has approved it; otherwise new media would go live unreviewed.
 */
export function canAddMemoryMedia(
  memory: { submitterId: string; status: string; memorial: { ownerId: string } },
  userId: string
): boolean {
  if (memory.memorial.ownerId === userId) return true;
  return (
    memory.submitterId === userId &&
    (memory.status === "PENDING" || memory.status === "RETURNED")
  );
}

type MemoryRow = {
  id: string;
  name: string;
  withholdName: boolean;
  relation: string | null;
  text: string;
  createdAt: Date;
  images: {
    id: string;
    s3Key: string;
    caption: string | null;
    mediaType: "IMAGE" | "VIDEO";
  }[];
};

/**
 * Shape a memory for anonymous visitors. Fields are listed explicitly so that
 * a withheld name, or the submitter's user ID, never reaches the browser.
 */
export async function toPublicMemory(memory: MemoryRow) {
  return {
    id: memory.id,
    name: memory.withholdName ? "Anonymous" : memory.name,
    withholdName: memory.withholdName,
    relation: memory.relation,
    text: memory.text,
    createdAt: memory.createdAt.toISOString(),
    images: await Promise.all(
      memory.images.map(async (img) => {
        const isVideo = img.mediaType === "VIDEO";
        const url = await generateViewUrl(isVideo ? img.s3Key : fullKeyFromBase(img.s3Key));
        return {
          id: img.id,
          caption: img.caption,
          mediaType: img.mediaType,
          thumbUrl: isVideo ? url : await generateViewUrl(thumbKeyFromBase(img.s3Key)),
          url,
        };
      })
    ),
  };
}
