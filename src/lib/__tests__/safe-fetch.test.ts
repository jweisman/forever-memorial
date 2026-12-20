import http from "node:http";
import type { AddressInfo } from "node:net";
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { fetchPublicHtml, isPublicAddress } from "@/lib/safe-fetch";

describe("isPublicAddress", () => {
  it.each(["8.8.8.8", "172.32.0.1", "2606:4700::1111"])("allows %s", (ip) => {
    expect(isPublicAddress(ip)).toBe(true);
  });

  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "fd00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "64:ff9b::7f00:1",
    "2002:7f00:1::",
    "not-an-ip",
  ])("blocks %s", (ip) => {
    expect(isPublicAddress(ip)).toBe(false);
  });
});

describe("fetchPublicHtml", () => {
  let server: http.Server;
  let port: number;
  let hits: string[] = [];

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      hits.push(req.url!);
      if (req.url === "/to-private") {
        res.writeHead(302, { Location: "http://169.254.169.254/latest/" }).end();
      } else if (req.url === "/to-page") {
        res.writeHead(302, { Location: "/page" }).end();
      } else if (req.url === "/loop") {
        res.writeHead(302, { Location: "/loop" }).end();
      } else if (req.url === "/big") {
        res.end("x".repeat(2 * 1024 * 1024));
      } else if (req.url === "/error") {
        res.writeHead(500).end("nope");
      } else {
        res.end("<title>Hi</title>");
      }
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));
  beforeEach(() => {
    hits = [];
  });

  // Treat only the local test server as "public"
  const get = (path: string, host = "127.0.0.1") =>
    fetchPublicHtml(`http://${host}:${port}${path}`, {
      isAddressAllowed: (ip) => ip === "127.0.0.1" || ip === "::1",
      allowedPorts: [String(port), ""],
    });

  it.each(["127.0.0.1", "localhost"])("does not connect to %s by default", async (host) => {
    const page = await fetchPublicHtml(`http://${host}:${port}/page`, {
      allowedPorts: [String(port)],
    });
    expect(page).toBeNull();
    expect(hits).toEqual([]);
  });

  it("rejects non-standard ports and schemes", async () => {
    expect(await fetchPublicHtml("http://example.com:6379/")).toBeNull();
    expect(await fetchPublicHtml("file:///etc/passwd")).toBeNull();
  });

  it("returns the HTML and the final URL after a redirect", async () => {
    expect(await get("/to-page")).toEqual({
      html: "<title>Hi</title>",
      url: `http://127.0.0.1:${port}/page`,
    });
  });

  it("does not follow a redirect to a private address", async () => {
    expect(await get("/to-private")).toBeNull();
  });

  it("gives up on redirect loops", async () => {
    expect(await get("/loop")).toBeNull();
    expect(hits).toHaveLength(4);
  });

  it("caps the response size", async () => {
    expect((await get("/big"))?.html.length).toBe(512 * 1024);
  });

  it("returns null for error responses", async () => {
    expect(await get("/error")).toBeNull();
  });
});
