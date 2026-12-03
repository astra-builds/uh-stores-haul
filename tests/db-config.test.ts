import { describe, expect, it } from "vitest";
import { databaseConfig } from "@/lib/db";

describe("database configuration", () => {
  it("accepts the names Turso's Vercel integration creates", () => {
    expect(databaseConfig({ DATABASE_TURSO_DATABASE_URL: "libsql://a", DATABASE_TURSO_AUTH_TOKEN: "t" })).toEqual({ url: "libsql://a", authToken: "t" });
  });
  it("prefers the shop's own names and never mixes pairs", () => {
    expect(databaseConfig({ DATABASE_URL: "libsql://own", TURSO_AUTH_TOKEN: "other" })).toEqual({ url: "libsql://own", authToken: undefined });
  });
  it("uses a local file on a computer but refuses to on Vercel", () => {
    expect(databaseConfig({}).url).toBe("file:./data/store.db");
    expect(() => databaseConfig({ VERCEL: "1" })).toThrow(/No database/);
  });
});
