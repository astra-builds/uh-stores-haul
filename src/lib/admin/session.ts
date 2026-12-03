import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  SESSION_COOKIE, SESSION_SECONDS, adminConfig, createSessionToken, passwordMatches, readSessionToken, type Session,
} from "./auth";
import { clearLoginAttempts, isRevoked, revokeSession, takeLoginAttempt } from "./auth-store";

export async function currentSession(): Promise<Session | null> {
  // Read the cookie first: it marks the page as per-request, so nothing here is ever prerendered.
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const config = adminConfig();
  if (!config.ok || !token) return null;
  const session = readSessionToken(token, config);
  return session && !(await isRevoked(session.sid)) ? session : null;
}

export const isAdmin = async () => (await currentSession()) !== null;

/** Call at the top of every admin page and server action. Route handlers use `isAdmin` and answer 401. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
});

async function clientKey(): Promise<string> {
  const list = await headers();
  const forwarded = list.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (forwarded || list.get("x-real-ip") || "unknown").slice(0, 64);
}

/** Returns a message to show when sign-in is refused, or null once the session cookie is set. */
export async function signIn(password: string): Promise<string | null> {
  const jar = await cookies();
  const config = adminConfig();
  if (!config.ok) return "The dashboard is locked until the settings below are fixed.";
  if (!password) return "Enter the dashboard password.";
  const who = await clientKey();
  const attempt = await takeLoginAttempt(who);
  if (!attempt.allowed) {
    return `Too many wrong passwords. Wait ${attempt.minutes} ${attempt.minutes === 1 ? "minute" : "minutes"}, then try again.`;
  }
  if (!passwordMatches(password.slice(0, 200), config)) return "That password is not right. Check it and try again.";
  await clearLoginAttempts(who);
  jar.set(SESSION_COOKIE, createSessionToken(config), { ...cookieOptions(), maxAge: SESSION_SECONDS });
  return null;
}

export async function signOut(): Promise<void> {
  const session = await currentSession();
  if (session) await revokeSession(session.sid, session.expires);
  (await cookies()).set(SESSION_COOKIE, "", { ...cookieOptions(), maxAge: 0 });
}
