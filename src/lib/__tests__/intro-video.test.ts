import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { getIntroVideo } from "../intro-video";

describe("getIntroVideo", () => {
  it("returns the English film for en", () => {
    expect(getIntroVideo("en").src).toBe("/videos/intro-en.mp4");
  });

  it("returns a film for he", () => {
    expect(getIntroVideo("he").src).toMatch(/^\/videos\/intro-\w+\.mp4$/);
  });

  it("falls back to English for an unknown locale", () => {
    expect(getIntroVideo("fr")).toEqual(getIntroVideo("en"));
  });

  it.each(["en", "he"])("points at files that exist in public/ (%s)", (locale) => {
    const { src, poster } = getIntroVideo(locale);
    expect(existsSync(join(process.cwd(), "public", src))).toBe(true);
    expect(existsSync(join(process.cwd(), "public", poster))).toBe(true);
  });
});
