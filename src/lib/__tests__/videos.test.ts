import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { getIntroVideo, getShareMemoryVideo } from "../videos";

describe.each([
  ["getIntroVideo", getIntroVideo, "/videos/intro-en.mp4"],
  ["getShareMemoryVideo", getShareMemoryVideo, "/videos/share-memory-en.mp4"],
])("%s", (_name, getVideo, enSrc) => {
  it("returns the English film for en", () => {
    expect(getVideo("en").src).toBe(enSrc);
  });

  it("returns a film for he", () => {
    expect(getVideo("he").src).toMatch(/^\/videos\/[\w-]+\.mp4$/);
  });

  it("falls back to English for an unknown locale", () => {
    expect(getVideo("fr")).toEqual(getVideo("en"));
  });

  it.each(["en", "he"])("points at files that exist in public/ (%s)", (locale) => {
    const { src, poster } = getVideo(locale);
    expect(existsSync(join(process.cwd(), "public", src))).toBe(true);
    expect(existsSync(join(process.cwd(), "public", poster))).toBe(true);
  });
});
