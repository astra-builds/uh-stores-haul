import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createClient, type Client, type Transaction } from "@libsql/client";
import { seedCatalog } from "./seed";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, category TEXT NOT NULL,
    price INTEGER NOT NULL, compare_at INTEGER, summary TEXT NOT NULL, description TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '[]', images TEXT NOT NULL DEFAULT '[]',
    featured INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS variants (
    id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    name TEXT NOT NULL, swatch TEXT, image TEXT, stock INTEGER NOT NULL DEFAULT 0, sort INTEGER NOT NULL DEFAULT 0,
    archived INTEGER NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS variants_product ON variants(product_id)`,
  `CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY, access_token TEXT NOT NULL, idempotency_key TEXT NOT NULL UNIQUE,
    customer_name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT, address TEXT NOT NULL, district TEXT NOT NULL,
    zone TEXT NOT NULL, note TEXT, payment_method TEXT NOT NULL, payment_status TEXT NOT NULL, status TEXT NOT NULL,
    subtotal INTEGER NOT NULL, delivery_fee INTEGER NOT NULL, total INTEGER NOT NULL, trx_id TEXT,
    gateway_tran_id TEXT UNIQUE, cancel_reason TEXT, stock_held INTEGER NOT NULL DEFAULT 1, items TEXT NOT NULL,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS orders_phone ON orders(phone)`,
  `CREATE INDEX IF NOT EXISTS orders_created ON orders(created_at)`,
  `CREATE TABLE IF NOT EXISTS order_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL, kind TEXT NOT NULL, detail TEXT, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL, created_at TEXT NOT NULL)`,
];

type Store = { client?: Client; ready?: Promise<Client>; queue: Promise<unknown> };
const globalStore = globalThis as unknown as { __uhStore?: Store };
const store: Store = (globalStore.__uhStore ??= { queue: Promise.resolve() });

/** Where the database lives. Our own names win; the others are what Turso's Vercel integration creates. */
export function databaseConfig(env: Record<string, string | undefined> = process.env) {
  const pairs = [
    ["DATABASE_URL", "DATABASE_AUTH_TOKEN"],
    ["DATABASE_TURSO_DATABASE_URL", "DATABASE_TURSO_AUTH_TOKEN"],
    ["TURSO_DATABASE_URL", "TURSO_AUTH_TOKEN"],
  ] as const;
  for (const [url, token] of pairs) {
    if (env[url]) return { url: env[url], authToken: env[token] || undefined };
  }
  if (env.VERCEL) {
    throw new Error("No database is configured. Set DATABASE_URL and DATABASE_AUTH_TOKEN; Vercel cannot keep a local file.");
  }
  return { url: "file:./data/store.db", authToken: undefined };
}

function connect(): Client {
  const config = databaseConfig();
  if (config.url.startsWith("file:")) mkdirSync(dirname(config.url.slice("file:".length)) || ".", { recursive: true });
  return createClient(config);
}

/** The ready-to-use database: schema created and catalogue seeded on first run. */
export function db(): Promise<Client> {
  store.ready ??= (async () => {
    const client = connect();
    await client.batch(SCHEMA, "write");
    await seedCatalog(client);
    store.client = client;
    return client;
  })().catch((error) => {
    store.ready = undefined;
    throw error;
  });
  return store.ready;
}

const isBusy = (error: unknown) => /SQLITE_BUSY|database is locked/i.test(String(error));

/**
 * Runs `work` inside a write transaction. Writes are queued in this process and retried when
 * another process holds the lock, so stock can never be oversold.
 */
export function writeTx<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
  const run = async (): Promise<T> => {
    const client = await db();
    for (let attempt = 0; ; attempt++) {
      let tx: Transaction | undefined;
      try {
        tx = await client.transaction("write");
        const result = await work(tx);
        await tx.commit();
        return result;
      } catch (error) {
        await tx?.rollback().catch(() => {});
        if (!isBusy(error) || attempt >= 5) throw error;
        await new Promise((resolve) => setTimeout(resolve, 40 * 2 ** attempt));
      } finally {
        tx?.close();
      }
    }
  };
  const result = store.queue.then(run, run);
  store.queue = result.catch(() => {});
  return result;
}

/** For tests: forget the connection so the next call opens DATABASE_URL again. */
export function resetDbForTests(): void {
  store.client?.close();
  store.client = undefined;
  store.ready = undefined;
  store.queue = Promise.resolve();
}
