import type { Client, Transaction } from "@libsql/client";
import { db, writeTx } from "../db";

/** Sign-in attempts and signed-out sessions. Kept in the database so a restart does not reset them. */

export const LOGIN_WINDOW_MS = 15 * 60_000;
export const MAX_ATTEMPTS_PER_CLIENT = 5;
/** A ceiling across all addresses, because a visitor's address can be faked. */
export const MAX_ATTEMPTS_TOTAL = 40;

const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS admin_attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, client TEXT NOT NULL, at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS admin_signed_out (sid TEXT PRIMARY KEY, expires INTEGER NOT NULL)",
];

const prepared = new WeakMap<Client, Promise<unknown>>();

async function authDb(): Promise<Client> {
  const client = await db();
  let ready = prepared.get(client);
  if (!ready) {
    ready = writeTx(async (tx) => {
      for (const sql of SCHEMA) await tx.execute(sql);
    });
    prepared.set(client, ready);
    ready.catch(() => prepared.delete(client));
  }
  await ready;
  return client;
}

const count = async (tx: Transaction, sql: string, args: (string | number)[]) => {
  const { rows } = await tx.execute({ sql, args });
  return { n: Number(rows[0].n), oldest: Number(rows[0].oldest ?? 0) };
};

/**
 * Reserves one attempt before the password is checked, so parallel guesses cannot slip past the limit.
 * A refused attempt is not recorded, which lets the lock expire on its own.
 */
export async function takeLoginAttempt(who: string, now = Date.now()): Promise<{ allowed: true } | { allowed: false; minutes: number }> {
  await authDb();
  return writeTx(async (tx) => {
    const since = now - LOGIN_WINDOW_MS;
    await tx.execute({ sql: "DELETE FROM admin_attempts WHERE at <= ?", args: [since] });
    const mine = await count(tx, "SELECT COUNT(*) AS n, MIN(at) AS oldest FROM admin_attempts WHERE client = ?", [who]);
    const all = await count(tx, "SELECT COUNT(*) AS n, MIN(at) AS oldest FROM admin_attempts", []);
    const blocked = mine.n >= MAX_ATTEMPTS_PER_CLIENT ? mine : all.n >= MAX_ATTEMPTS_TOTAL ? all : null;
    if (blocked) return { allowed: false as const, minutes: Math.max(1, Math.ceil((blocked.oldest + LOGIN_WINDOW_MS - now) / 60_000)) };
    await tx.execute({ sql: "INSERT INTO admin_attempts (client, at) VALUES (?, ?)", args: [who, now] });
    return { allowed: true as const };
  });
}

export async function clearLoginAttempts(who: string): Promise<void> {
  await authDb();
  await writeTx((tx) => tx.execute({ sql: "DELETE FROM admin_attempts WHERE client = ?", args: [who] }));
}

export async function revokeSession(sid: string, expires: number): Promise<void> {
  await authDb();
  await writeTx(async (tx) => {
    await tx.execute({ sql: "DELETE FROM admin_signed_out WHERE expires <= ?", args: [Date.now()] });
    await tx.execute({ sql: "INSERT OR IGNORE INTO admin_signed_out (sid, expires) VALUES (?, ?)", args: [sid, expires] });
  });
}

export async function isRevoked(sid: string): Promise<boolean> {
  const client = await authDb();
  const { rows } = await client.execute({ sql: "SELECT 1 FROM admin_signed_out WHERE sid = ?", args: [sid] });
  return rows.length > 0;
}
