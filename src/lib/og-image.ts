// Link-preview (og:image) size and URLs, shared by the memorial page's
// metadata and the /api/memorials/[id]/og-image route.
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/** Shown when a memorial has no photo. */
export const DEFAULT_OG_IMAGE = "/images/og-default.jpg";

/**
 * Permanent preview URL for a memorial's photo. `v` changes whenever the
 * memorial is saved, so apps that cache previews pick up a new photo.
 */
export function memorialOgImagePath(memorialId: string, updatedAt: Date): string {
  return `/api/memorials/${memorialId}/og-image?v=${updatedAt.getTime()}`;
}
