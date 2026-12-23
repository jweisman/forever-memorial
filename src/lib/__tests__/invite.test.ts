import { describe, it, expect } from "vitest";
import {
  buildInviteUrl,
  buildInviteText,
  whatsappShareUrl,
  emailShareUrl,
} from "../invite";

describe("buildInviteUrl", () => {
  it("links to the Share a Memory section with no locale prefix", () => {
    expect(buildInviteUrl("https://leolamforever.com", "abc-jane-doe")).toBe(
      "https://leolamforever.com/memorial/abc-jane-doe#share-memory"
    );
  });

  it("tolerates a trailing slash on the base URL", () => {
    expect(buildInviteUrl("https://leolamforever.com/", "s")).toBe(
      "https://leolamforever.com/memorial/s#share-memory"
    );
  });
});

describe("buildInviteText", () => {
  it("puts the link on its own line after the message", () => {
    expect(buildInviteText("  Please share.  ", "https://x/y")).toBe(
      "Please share.\n\nhttps://x/y"
    );
  });

  it("sends just the link when the message is empty", () => {
    expect(buildInviteText("   ", "https://x/y")).toBe("https://x/y");
  });
});

describe("whatsappShareUrl", () => {
  it("encodes the text, including newlines and Hebrew", () => {
    const url = whatsappShareUrl("שלום & hi\nhttps://x/y#share-memory");
    expect(url.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(url.slice("https://wa.me/?text=".length))).toBe(
      "שלום & hi\nhttps://x/y#share-memory"
    );
  });
});

describe("emailShareUrl", () => {
  it("builds a mailto link with encoded subject and body (spaces as %20)", () => {
    const url = emailShareUrl("Share a memory of Jane", "Line 1\n\nhttps://x/y");
    expect(url).toBe(
      "mailto:?subject=Share%20a%20memory%20of%20Jane&body=Line%201%0A%0Ahttps%3A%2F%2Fx%2Fy"
    );
  });
});
