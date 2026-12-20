import sanitizeHtml from "sanitize-html";

const LIFE_STORY_ALLOWED_TAGS = ["p", "br", "strong", "em", "h2", "h3"];

/**
 * Sanitize Life Story rich text. Must be applied on every write path, and again
 * on read so rows stored before sanitization was enforced cannot execute.
 *
 * Text without "<" is returned untouched: RichTextContent renders it as plain
 * text, so HTML-escaping it here would show literal entities to the reader.
 */
export function sanitizeLifeStory(raw: string | null | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  if (!value.includes("<")) return value;
  return (
    sanitizeHtml(value, {
      allowedTags: LIFE_STORY_ALLOWED_TAGS,
      allowedAttributes: {},
    }) || null
  );
}

/**
 * Serialize data for an inline <script type="application/ld+json">.
 * JSON.stringify leaves "<" alone, so "</script>" in user text would otherwise
 * close the tag and inject markup.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
