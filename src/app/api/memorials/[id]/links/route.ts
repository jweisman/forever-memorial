import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isUserDisabled } from "@/lib/admin";
import { withHandler } from "@/lib/api-error";
import { fetchPublicHtml } from "@/lib/safe-fetch";

export const GET = withHandler(async (
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) => {
  const { id } = await params;

  const memorial = await prisma.memorial.findUnique({
    where: { id },
    select: { id: true, disabled: true },
  });

  if (!memorial || memorial.disabled) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const links = await prisma.memorialLink.findMany({
    where: { memorialId: id },
    orderBy: { order: "asc" },
  });

  return NextResponse.json(links);
});

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
}

/** Read the <meta property/name="..." content="..."> tags into a map (first one wins). */
function parseMetaTags(html: string): Map<string, string> {
  const tags = new Map<string, string>();
  // Bounded quantifiers keep matching linear on hostile input.
  for (const [tag] of html.matchAll(/<meta\s[^>]{0,5000}>/gi)) {
    const attrs: Record<string, string> = {};
    for (const [, name, dq, sq] of tag.matchAll(
      /\s(property|name|content)\s{0,10}=\s{0,10}(?:"([^"]*)"|'([^']*)')/gi
    )) {
      attrs[name.toLowerCase()] = dq ?? sq;
    }
    const key = (attrs.property ?? attrs.name)?.toLowerCase();
    if (key && attrs.content && !tags.has(key)) {
      tags.set(key, decodeHtmlEntities(attrs.content));
    }
  }
  return tags;
}

async function fetchOgData(url: string): Promise<{ title: string | null; description: string | null; imageUrl: string | null }> {
  const page = await fetchPublicHtml(url);
  if (!page) return { title: null, description: null, imageUrl: null };
  const { html } = page;
  const meta = parseMetaTags(html);

  // Title: og:title → twitter:title → <title> tag
  const rawPageTitle = html.match(/<title[^>]{0,200}>([^<]{1,1000})<\/title>/i)?.[1]?.trim();
  const title =
    meta.get("og:title") ??
    meta.get("twitter:title") ??
    (rawPageTitle ? decodeHtmlEntities(rawPageTitle) : null);

  // Description: og:description → twitter:description
  const description =
    meta.get("og:description") ?? meta.get("twitter:description") ?? null;

  // Image: og:image → twitter:image; resolve relative URLs
  const rawImage = meta.get("og:image") ?? meta.get("twitter:image");
  let imageUrl: string | null = null;
  if (rawImage) {
    try {
      const resolved = new URL(rawImage, page.url);
      if (/^https?:$/.test(resolved.protocol)) imageUrl = resolved.toString();
    } catch {
      // Ignore malformed image URLs
    }
  }

  return { title, description, imageUrl };
}

export const POST = withHandler(async (
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) => {
  const { id } = await params;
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

  if (!memorial) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (memorial.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const rawUrl = typeof body.url === "string" ? body.url.trim() : "";
  const titleOverride = typeof body.title === "string" ? body.title.trim() : "";

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
  }

  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    return NextResponse.json({ error: "URL must use http or https" }, { status: 400 });
  }

  const maxOrder = await prisma.memorialLink.aggregate({
    where: { memorialId: id },
    _max: { order: true },
  });

  const og = await fetchOgData(rawUrl);

  const domain = parsedUrl.hostname.replace(/^www\./, "");
  const resolvedTitle = titleOverride || og.title || domain;

  const link = await prisma.memorialLink.create({
    data: {
      memorialId: id,
      url: rawUrl,
      title: resolvedTitle,
      description: og.description,
      imageUrl: og.imageUrl,
      order: (maxOrder._max.order ?? -1) + 1,
    },
  });

  return NextResponse.json(link, { status: 201 });
});
