import dns from "node:dns";
import { isIP, type LookupFunction } from "node:net";
import ipaddr from "ipaddr.js";
import { Agent } from "undici";
import { AppError } from "../errors.ts";

/**
 * SSRF protection. The server fetches URLs supplied by the user, so without this
 * it could be pointed at localhost, the local network or cloud metadata endpoints.
 *
 * Hostnames are checked inside the socket's own DNS lookup: the address checked is
 * the address connected to, so a second DNS answer cannot bypass the check.
 */
export function createPublicOnlyAgent(): Agent {
  return new Agent({ connect: { lookup: publicOnlyLookup } });
}

/** Node skips DNS lookup for literal IPs, so those must be checked separately. */
export function assertPublicIfLiteralIp(url: URL): void {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !isPublicAddress(host)) throw notAllowed();
}

export function isPublicAddress(address: string): boolean {
  // process() unwraps IPv4-mapped IPv6 such as ::ffff:127.0.0.1.
  return ipaddr.process(address).range() === "unicast";
}

const publicOnlyLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, []);
    const first = addresses[0];
    if (!first || !addresses.every(({ address }) => isPublicAddress(address))) {
      return callback(notAllowed(), []);
    }
    if (options.all) return callback(null, addresses);
    callback(null, first.address, first.family);
  });
};

function notAllowed(): AppError {
  return new AppError(422, "URL_NOT_ALLOWED", "That URL points to a private or local address.");
}
