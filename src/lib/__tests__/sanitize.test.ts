import { describe, it, expect } from "vitest";
import { sanitizeLifeStory, serializeJsonLd } from "@/lib/sanitize";

describe("sanitizeLifeStory", () => {
  it("strips scripts and event handlers", () => {
    expect(sanitizeLifeStory('<p onclick="x()">Hi</p><script>x()</script>')).toBe("<p>Hi</p>");
  });

  it("leaves plain text untouched, including ampersands", () => {
    expect(sanitizeLifeStory("  Tom & Jane  ")).toBe("Tom & Jane");
  });

  it.each([null, undefined, "", "  ", "<script>x()</script>"])("returns null for %s", (v) => {
    expect(sanitizeLifeStory(v)).toBeNull();
  });
});

describe("serializeJsonLd", () => {
  it("cannot close the script tag and round-trips the data", () => {
    const data = { name: "</script><script>alert(1)</script>" };
    const out = serializeJsonLd(data);
    expect(out).not.toContain("<");
    expect(JSON.parse(out)).toEqual(data);
  });
});
