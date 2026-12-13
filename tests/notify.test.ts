import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetDbForTests } from "@/lib/db";
import { notifyOwner } from "@/lib/notify";
import { createOrder } from "@/lib/orders";
import { checkoutSchema } from "@/lib/validation";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "uh-notify-"));
  process.env.DATABASE_URL = `file:${join(dir, "store.db")}`;
  process.env.ORDER_WHATSAPP_NUMBER = "01700000000";
  process.env.CALLMEBOT_API_KEY = "test-key";
  resetDbForTests();
});
afterEach(() => {
  delete process.env.ORDER_WHATSAPP_NUMBER;
  delete process.env.CALLMEBOT_API_KEY;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetDbForTests();
  rmSync(dir, { recursive: true, force: true });
});

const place = () =>
  createOrder(
    checkoutSchema.parse({
      customerName: "Private Person",
      phone: "01912345678",
      district: "Dhaka",
      zone: "dhaka",
      address: "House 1, Road 2, Dhanmondi",
      paymentMethod: "cod",
      lines: [{ variantId: "buckle-saddle-bag--0", qty: 2 }],
      idempotencyKey: "notify-key-1",
    }),
  );

describe("order message to the owner", () => {
  it("sends item names and quantities once, with no customer details", async () => {
    const calls: URL[] = [];
    vi.stubGlobal("fetch", async (url: URL) => (calls.push(url), new Response("ok")));
    const order = await place();
    await notifyOwner(order);
    await notifyOwner(order);
    expect(calls).toHaveLength(1);
    expect(calls[0].searchParams.get("phone")).toBe("+8801700000000");
    const text = calls[0].searchParams.get("text")!;
    expect(text).toContain("Buckle Saddle Bag (Camel) x 2");
    expect(text).not.toMatch(/Private|01912345678|Dhanmondi/);
  });

  it("tries again later when the service refuses, without logging the number", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    let status = 500;
    let calls = 0;
    vi.stubGlobal("fetch", async () => (calls++, new Response("", { status })));
    const order = await place();
    await notifyOwner(order);
    status = 200;
    await notifyOwner(order);
    expect(calls).toBe(2);
    expect(log.mock.calls.join(" ")).not.toContain("8801700000000");
  });
});
