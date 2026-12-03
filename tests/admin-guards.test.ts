import { beforeEach, describe, expect, it, vi } from "vitest";
import { signInAction } from "@/app/admin/login/actions";
import { signOutAction } from "@/app/admin/(dash)/actions";
import DashboardLayout from "@/app/admin/(dash)/layout";
import { changePaymentAction, changeStatusAction } from "@/app/admin/(dash)/orders/actions";
import OrderPage, { generateMetadata as orderMetadata } from "@/app/admin/(dash)/orders/[id]/page";
import PrintPage, { generateMetadata as printMetadata } from "@/app/admin/(dash)/orders/[id]/print/page";
import OrdersPage from "@/app/admin/(dash)/orders/page";
import OverviewPage from "@/app/admin/(dash)/page";
import { saveProductAction, uploadImageAction } from "@/app/admin/(dash)/products/actions";
import EditProductPage from "@/app/admin/(dash)/products/[id]/page";
import NewProductPage from "@/app/admin/(dash)/products/new/page";
import ProductsPage from "@/app/admin/(dash)/products/page";
import { saveSettingsAction } from "@/app/admin/(dash)/settings/actions";
import SettingsPage from "@/app/admin/(dash)/settings/page";
import { GET as exportOrders } from "@/app/api/admin/orders/export/route";
import { createSessionToken } from "@/lib/admin/auth";
import { getProductForm } from "@/lib/admin/products";
import { db } from "@/lib/db";
import { createOrder, getOrder } from "@/lib/orders";
import { getSettings } from "@/lib/settings";
import { checkoutSchema } from "@/lib/validation";
import { ADMIN_ENV, useTestStore } from "./admin-helpers";

const request = vi.hoisted(() => ({ cookie: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (request.cookie ? { value: request.cookie } : undefined), set: () => {} }),
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
  notFound: () => {
    throw new Error("NOT FOUND");
  },
  usePathname: () => "/admin",
  useRouter: () => ({}),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

useTestStore();

const keys = { password: ADMIN_ENV.ADMIN_PASSWORD, secret: ADMIN_ENV.SESSION_SECRET };
const form = (fields: Record<string, string | Blob>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
};
const placeOrder = () =>
  createOrder(checkoutSchema.parse({
    customerName: "Private Person", phone: "01712345678", district: "Dhaka", zone: "dhaka",
    address: "House 1, Road 2, Dhanmondi", paymentMethod: "cod",
    lines: [{ variantId: "phone-grip-pad--0", qty: 1 }], idempotencyKey: "guard-test-key",
  }));

const strangers: [string, () => string | undefined][] = [
  ["no cookie", () => undefined],
  ["a forged cookie", () => createSessionToken({ ...keys, secret: "z".repeat(20) + "abcdefghijkl" })],
  ["an expired cookie", () => createSessionToken(keys, Date.now() - 8 * 24 * 3_600_000)],
  ["junk", () => "admin=true"],
];

describe.each(strangers)("a visitor with %s", (_name, cookie) => {
  beforeEach(() => {
    request.cookie = cookie();
  });

  it("is sent to sign-in by every page", async () => {
    const order = await placeOrder();
    const params = Promise.resolve({ id: order.id });
    const searchParams = Promise.resolve({});
    const pages: (() => unknown)[] = [
      () => DashboardLayout({ children: null }),
      () => OverviewPage(),
      () => OrdersPage({ searchParams }),
      () => OrderPage({ params }),
      () => orderMetadata({ params }),
      () => PrintPage({ params }),
      () => printMetadata({ params }),
      () => ProductsPage({ searchParams }),
      () => NewProductPage(),
      () => EditProductPage({ params: Promise.resolve({ id: "buckle-saddle-bag" }), searchParams }),
      () => SettingsPage(),
    ];
    for (const page of pages) await expect(async () => page()).rejects.toThrow("REDIRECT /admin/login");
  });

  it("changes nothing through any action and gets no export", async () => {
    const order = await placeOrder();
    const product = (await getProductForm("buckle-saddle-bag"))!;
    const settings = await getSettings();

    await expect(changeStatusAction({}, form({ id: order.id, from: "pending", to: "cancelled" }))).rejects.toThrow("REDIRECT");
    await expect(changePaymentAction({}, form({ id: order.id, from: "unpaid", action: "received" }))).rejects.toThrow("REDIRECT");
    await expect(signOutAction()).rejects.toThrow("REDIRECT /admin/login");
    expect((await saveProductAction({ ...product, price: "1" })).ok).toBe(false);
    expect((await uploadImageAction(form({ file: new Blob([Uint8Array.from([0xff, 0xd8, 0xff])]) }))).ok).toBe(false);
    expect((await saveSettingsAction({ ...settings, deliveryDhaka: "0", deliveryOutside: "0", bkashNumber: "01999999999" })).ok).toBe(false);

    const response = await exportOrders(new Request("http://shop.test/api/admin/orders/export"));
    expect(response.status).toBe(401);
    expect(await response.text()).not.toContain("Private Person");

    expect(await getOrder(order.id)).toEqual(order);
    expect((await getProductForm("buckle-saddle-bag"))!.price).toBe("1450");
    expect(await getSettings()).toEqual(settings);
    expect((await (await db()).execute("SELECT COUNT(*) AS n FROM media")).rows[0].n).toBe(0);
  });
});

describe("the signed-in owner", () => {
  beforeEach(() => {
    request.cookie = createSessionToken(keys);
  });

  it("can act and export", async () => {
    const order = await placeOrder();
    expect(await changeStatusAction({}, form({ id: order.id, from: "pending", to: "confirmed" }))).toEqual({});
    expect(await changeStatusAction({}, form({ id: order.id, from: "pending", to: "cancelled" }))).toHaveProperty("error");
    const response = await exportOrders(new Request("http://shop.test/api/admin/orders/export?status=to-ship"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toContain("Private Person");
  });

  it("is not signed in by a wrong password", async () => {
    expect(await signInAction({}, form({ password: "wrong-password" }))).toHaveProperty("error");
  });
});
