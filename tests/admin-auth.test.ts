import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_SECONDS, adminConfig, createSessionToken, passwordMatches, readSessionToken } from "@/lib/admin/auth";
import { LOGIN_WINDOW_MS, MAX_ATTEMPTS_PER_CLIENT, MAX_ATTEMPTS_TOTAL, takeLoginAttempt } from "@/lib/admin/auth-store";
import { currentSession, signIn, signOut } from "@/lib/admin/session";
import { ADMIN_ENV, useTestStore } from "./admin-helpers";

const request = vi.hoisted(() => ({
  jar: new Map<string, { value: string; options?: Record<string, unknown> }>(),
  ip: "203.0.113.7",
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => request.jar.get(name),
    set: (name: string, value: string, options: Record<string, unknown>) =>
      value ? request.jar.set(name, { value, options }) : request.jar.delete(name),
  }),
  headers: async () => new Headers({ "x-forwarded-for": request.ip }),
}));

useTestStore();
beforeEach(() => {
  request.jar.clear();
  request.ip = "203.0.113.7";
});

const keys = { password: ADMIN_ENV.ADMIN_PASSWORD, secret: ADMIN_ENV.SESSION_SECRET };

describe("dashboard configuration", () => {
  it("stays locked when a variable is missing or weak, and says what to set", () => {
    expect(adminConfig({})).toMatchObject({ ok: false, problems: [expect.stringMatching(/ADMIN_PASSWORD/), expect.stringMatching(/SESSION_SECRET/)] });
    expect(adminConfig({ ...ADMIN_ENV, ADMIN_PASSWORD: "short" }).ok).toBe(false);
    expect(adminConfig({ ...ADMIN_ENV, ADMIN_PASSWORD: "aaaaaaaaaaaaaa" }).ok).toBe(false);
    expect(adminConfig({ ...ADMIN_ENV, ADMIN_PASSWORD: "Password123" }).ok).toBe(false);
    expect(adminConfig({ ...ADMIN_ENV, SESSION_SECRET: "abc123" }).ok).toBe(false);
    expect(adminConfig({ ...ADMIN_ENV, SESSION_SECRET: "x".repeat(64) }).ok).toBe(false);
    expect(adminConfig({ ADMIN_PASSWORD: ADMIN_ENV.SESSION_SECRET, SESSION_SECRET: ADMIN_ENV.SESSION_SECRET }).ok).toBe(false);
    expect(adminConfig(ADMIN_ENV).ok).toBe(true);
  });
});

describe("session cookie", () => {
  it("accepts its own token until it expires", () => {
    const now = Date.now();
    const token = createSessionToken(keys, now);
    expect(readSessionToken(token, keys, now + 1000)).not.toBeNull();
    expect(readSessionToken(token, keys, now + SESSION_SECONDS * 1000 + 1)).toBeNull();
  });

  it("rejects forged, edited and foreign tokens", () => {
    const token = createSessionToken(keys);
    const [body, signature] = token.split(".");
    const longer = Buffer.from(JSON.stringify({ sid: "x", expires: Date.now() + 1e12 })).toString("base64url");
    const wrongKey = createHmac("sha256", "not-the-secret").update(longer).digest("base64url");
    const plainSecret = createHmac("sha256", keys.secret).update(longer).digest("base64url");
    for (const forged of ["", "abc", `${longer}.${signature}`, `${longer}.${wrongKey}`, `${longer}.${plainSecret}`, `${longer}.`, `${body}.${signature}x`, `${body}.${signature}.extra`]) {
      expect(readSessionToken(forged, keys), forged).toBeNull();
    }
    expect(readSessionToken(token, { ...keys, secret: `${keys.secret}!` })).toBeNull();
    // Changing the password signs every device out.
    expect(readSessionToken(token, { ...keys, password: "another-long-Password" })).toBeNull();
  });

  it("compares passwords exactly", () => {
    expect(passwordMatches(keys.password, keys)).toBe(true);
    expect(passwordMatches(`${keys.password} `, keys)).toBe(false);
    expect(passwordMatches("", keys)).toBe(false);
  });
});

describe("signing in", () => {
  it("sets an httpOnly, SameSite cookie and signing out kills that session even if it was copied", async () => {
    expect(await signIn(keys.password)).toBeNull();
    const cookie = request.jar.get("uh_admin")!;
    expect(cookie.options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_SECONDS });
    expect(await currentSession()).not.toBeNull();
    await signOut();
    expect(request.jar.has("uh_admin")).toBe(false);
    request.jar.set("uh_admin", cookie);
    expect(await currentSession()).toBeNull();
  });

  it("refuses everything while the settings are weak, even a once-valid cookie", async () => {
    await signIn(keys.password);
    process.env.SESSION_SECRET = "short";
    expect(await currentSession()).toBeNull();
    expect(await signIn(keys.password)).toMatch(/locked/);
  });

  it("locks an address after repeated wrong passwords, then lets it back in later", async () => {
    for (let i = 0; i < MAX_ATTEMPTS_PER_CLIENT; i++) expect(await signIn("wrong-password")).toMatch(/not right/);
    expect(await signIn(keys.password)).toMatch(/Too many/);
    expect(request.jar.size).toBe(0);
    request.ip = "198.51.100.4";
    expect(await signIn(keys.password)).toBeNull();
    expect(await takeLoginAttempt("203.0.113.7", Date.now() + LOGIN_WINDOW_MS + 1000)).toEqual({ allowed: true });
  });

  it("holds the limit against parallel guesses and faked addresses", async () => {
    const same = await Promise.all(Array.from({ length: 20 }, () => takeLoginAttempt("a")));
    expect(same.filter((r) => r.allowed)).toHaveLength(MAX_ATTEMPTS_PER_CLIENT);
    const many = await Promise.all(Array.from({ length: 60 }, (_, i) => takeLoginAttempt(`fake-${i}`)));
    expect(many.filter((r) => r.allowed)).toHaveLength(MAX_ATTEMPTS_TOTAL - MAX_ATTEMPTS_PER_CLIENT);
  });
});
