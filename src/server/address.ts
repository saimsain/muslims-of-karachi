/**
 * The address a visitor comes from. Anyone can send any header, so only two are believed: the one the host
 * is known to set itself (TRUSTED_IP_HEADER), or the last entry of X-Forwarded-For, which the nearest proxy adds.
 * The site must therefore run behind a proxy; see README.
 */
export function visitorAddress(header: (name: string) => string | null, trusted = process.env.TRUSTED_IP_HEADER): string {
  const raw = trusted ? header(trusted) : header("x-forwarded-for")?.split(",").at(-1);
  return groupAddress(raw ?? "") || "local";
}
/** One home or phone gets a whole /64 of IPv6 addresses, so they count as one. */
export function groupAddress(raw: string): string {
  const s = raw.trim().toLowerCase().replace(/^\[([^\]]*)\].*$/, "$1").replace(/%.*$/, "");
  const v4 = /^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?$/.exec(s);
  if (v4) return v4[1]!;
  if (!s.includes(":")) return s;
  const [a = "", b] = s.split("::");
  const head = a ? a.split(":") : [], tail = b ? b.split(":") : [];
  const full = b === undefined ? head : [...head, ...Array<string>(Math.max(0, 8 - head.length - tail.length)).fill("0"), ...tail];
  return `${full.slice(0, 4).map((x) => (parseInt(x, 16) || 0).toString(16)).join(":")}::/64`;
}
