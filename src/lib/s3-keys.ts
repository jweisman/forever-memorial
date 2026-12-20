const MEDIA_EXTENSION = /^(jpg|jpeg|png|webp|gif|mp4|webm|mov)$/;

/**
 * Check that a client-supplied S3 key is exactly the key the server issued for
 * this image: `${prefix}/${imageId}.${ext}`.
 *
 * Stored keys are later turned into presigned view URLs and deleted with the
 * record, so accepting an arbitrary key exposes every object in the bucket.
 */
export function isIssuedMediaKey(
  s3Key: unknown,
  prefix: string,
  imageId: unknown
): s3Key is string {
  if (typeof s3Key !== "string" || typeof imageId !== "string") return false;
  if (!/^[A-Za-z0-9-]+$/.test(imageId)) return false;
  const start = `${prefix}/${imageId}.`;
  return s3Key.startsWith(start) && MEDIA_EXTENSION.test(s3Key.slice(start.length));
}
