/**
 * The visitor's address, for rate limits. The proxy in front of the app appends the real address
 * last; earlier entries can be typed by anyone.
 */
export function clientAddress(headers: Pick<Headers, "get">): string | null {
  const last = headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || headers.get("x-real-ip")?.trim();
  return last ? last.slice(0, 64) : null;
}
