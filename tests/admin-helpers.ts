import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach } from "vitest";
import { resetDbForTests } from "@/lib/db";

export const ADMIN_ENV = { ADMIN_PASSWORD: "velvet-Tumbler-42", SESSION_SECRET: "k3J9vQxT7mZpL2wR8nYcB4hF6dS1aG5e" };

/** A fresh database for every test, with the dashboard configured. */
export function useTestStore() {
  let dir = "";
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "uh-admin-test-"));
    process.env.DATABASE_URL = `file:${join(dir, "store.db")}`;
    Object.assign(process.env, ADMIN_ENV);
    delete process.env.SSLCZ_STORE_ID;
    delete process.env.SSLCZ_STORE_PASSWORD;
    resetDbForTests();
  });
  afterEach(() => {
    resetDbForTests();
    rmSync(dir, { recursive: true, force: true });
  });
}
