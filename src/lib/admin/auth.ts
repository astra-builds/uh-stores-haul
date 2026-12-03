import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** Pure session and password checks. Nothing here touches cookies or the database. */

export const SESSION_COOKIE = "uh_admin";
export const SESSION_SECONDS = 7 * 24 * 60 * 60;
export const MIN_PASSWORD_LENGTH = 10;
export const MIN_SECRET_LENGTH = 32;

export type AdminKeys = { password: string; secret: string };
export type AdminConfig = ({ ok: true } & AdminKeys) | { ok: false; problems: string[] };

const COMMON_PASSWORDS = new Set([
  "password123", "password1234", "1234567890", "123456789a", "qwertyuiop", "admin12345", "administrator", "uhstoreshaul",
]);

/** The dashboard stays locked unless both variables are present and hard to guess. */
export function adminConfig(env: Record<string, string | undefined> = process.env): AdminConfig {
  const password = env.ADMIN_PASSWORD ?? "";
  const secret = env.SESSION_SECRET ?? "";
  const problems: string[] = [];

  if (!password) problems.push("Set ADMIN_PASSWORD to the password you want to sign in with.");
  else if (password.length < MIN_PASSWORD_LENGTH || new Set(password).size < 5 || COMMON_PASSWORDS.has(password.toLowerCase())) {
    problems.push(`Make ADMIN_PASSWORD harder to guess: at least ${MIN_PASSWORD_LENGTH} characters, not a common or repeated pattern.`);
  }

  if (!secret) problems.push(`Set SESSION_SECRET to a random string of at least ${MIN_SECRET_LENGTH} characters.`);
  else if (secret.length < MIN_SECRET_LENGTH || new Set(secret).size < 10) {
    problems.push(`Replace SESSION_SECRET with a random string of at least ${MIN_SECRET_LENGTH} characters.`);
  } else if (secret === password) problems.push("SESSION_SECRET must be different from ADMIN_PASSWORD.");

  return problems.length ? { ok: false, problems } : { ok: true, password, secret };
}

const hmac = (key: string | Buffer, value: string) => createHmac("sha256", key).update(value).digest();

/** The password is mixed into the signing key, so changing it signs every device out. */
const signingKey = (keys: AdminKeys) => hmac(keys.secret, `uh-admin-session\0${keys.password}`);

const sameBytes = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);

export function passwordMatches(attempt: string, keys: AdminKeys): boolean {
  // Comparing fixed-length digests hides both the content and the length of the real password.
  return sameBytes(hmac(keys.secret, attempt), hmac(keys.secret, keys.password));
}

export type Session = { sid: string; expires: number };

export function createSessionToken(keys: AdminKeys, now = Date.now()): string {
  const session: Session = { sid: randomBytes(16).toString("base64url"), expires: now + SESSION_SECONDS * 1000 };
  const body = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${body}.${hmac(signingKey(keys), body).toString("base64url")}`;
}

export function readSessionToken(token: string, keys: AdminKeys, now = Date.now()): Session | null {
  if (token.length > 512) return null;
  const [body, signature, ...rest] = token.split(".");
  if (!body || !signature || rest.length) return null;
  const expected = hmac(signingKey(keys), body).toString("base64url");
  if (!sameBytes(Buffer.from(signature), Buffer.from(expected))) return null;
  try {
    const session = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (typeof session?.sid !== "string" || typeof session.expires !== "number") return null;
    return session.expires > now ? { sid: session.sid, expires: session.expires } : null;
  } catch {
    return null;
  }
}
