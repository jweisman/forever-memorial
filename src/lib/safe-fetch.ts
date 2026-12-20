import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";

const MAX_BYTES = 512 * 1024;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 5000;

const blockedV4 = new net.BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16], // link-local, including cloud metadata
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blockedV4.addSubnet(address, prefix, "ipv4");
}

// IPv6 is allowlisted to global unicast. That already excludes loopback,
// unique-local, link-local, IPv4-mapped and NAT64 addresses.
const globalV6 = new net.BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
const blockedV6 = new net.BlockList();
blockedV6.addSubnet("2001::", 23, "ipv6"); // IETF assignments, including Teredo
blockedV6.addSubnet("2001:db8::", 32, "ipv6");
blockedV6.addSubnet("2002::", 16, "ipv6"); // 6to4 embeds an IPv4 address

export function isPublicAddress(address: string): boolean {
  const family = net.isIP(address);
  if (family === 4) return !blockedV4.check(address, "ipv4");
  if (family === 6) {
    return globalV6.check(address, "ipv6") && !blockedV6.check(address, "ipv6");
  }
  return false;
}

type Options = {
  isAddressAllowed?: (address: string) => boolean;
  allowedPorts?: string[];
};

type Page = { html: string } | { redirect: string };

function request(
  url: URL,
  isAddressAllowed: (address: string) => boolean,
  signal: AbortSignal
): Promise<Page> {
  // Checked in the connection's own DNS lookup, so the address that was
  // validated is the one connected to (no DNS-rebinding window).
  const lookup: net.LookupFunction = (hostname, options, callback) => {
    dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
      if (err) return callback(err, "", 0);
      if (!addresses.length || !addresses.every((a) => isAddressAllowed(a.address))) {
        return callback(new Error("Blocked address"), "", 0);
      }
      if (options.all) return callback(null, addresses);
      callback(null, addresses[0].address, addresses[0].family);
    });
  };

  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const req = client.get(
      url,
      {
        agent: false, // never reuse a pooled socket that skipped the lookup check
        lookup,
        signal,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.5",
          "Accept-Encoding": "identity",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.destroy();
          return resolve({ redirect: res.headers.location });
        }
        if (status < 200 || status >= 300) {
          res.destroy();
          return reject(new Error(`Unexpected status ${status}`));
        }

        // Link metadata lives in <head>, so a truncated page is still useful.
        const chunks: Buffer[] = [];
        let size = 0;
        const finish = () =>
          resolve({ html: Buffer.concat(chunks).subarray(0, MAX_BYTES).toString("utf8") });
        res.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
          size += chunk.length;
          if (size >= MAX_BYTES) {
            finish();
            res.destroy();
          }
        });
        res.on("end", finish);
        res.on("error", reject);
      }
    );
    req.on("error", reject);
  });
}

/**
 * Fetch a user-supplied URL's HTML without letting it reach internal services.
 * Every hop is checked, the body is capped and the whole operation is timed.
 * Returns null on any failure.
 */
export async function fetchPublicHtml(
  rawUrl: string,
  { isAddressAllowed = isPublicAddress, allowedPorts = ["", "80", "443"] }: Options = {}
): Promise<{ html: string; url: string } | null> {
  try {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    let url = new URL(rawUrl);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (url.protocol !== "http:" && url.protocol !== "https:") return null;
      if (!allowedPorts.includes(url.port)) return null;
      // IP literals never go through DNS lookup, so check them here.
      const host = url.hostname.replace(/^\[|\]$/g, "");
      if (net.isIP(host) && !isAddressAllowed(host)) return null;

      const page = await request(url, isAddressAllowed, signal);
      if ("html" in page) return { html: page.html, url: url.toString() };
      url = new URL(page.redirect, url);
    }
    return null;
  } catch {
    return null;
  }
}
