// Helpers for the owner's "Invite others" panel on the memorial page.

/**
 * The link put in invitations. It has no locale prefix, so each recipient gets
 * the page in their own language, and lands on the "Share a Memory" section,
 * where the how-to clip and the form are.
 */
export function buildInviteUrl(baseUrl: string, slug: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/memorial/${slug}#share-memory`;
}

/** The message as sent: the owner's text, a blank line, then the link. */
export function buildInviteText(message: string, url: string): string {
  const text = message.trim();
  return text ? `${text}\n\n${url}` : url;
}

export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function emailShareUrl(subject: string, body: string): string {
  // encodeURIComponent, not URLSearchParams: mail apps show "+" literally.
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
