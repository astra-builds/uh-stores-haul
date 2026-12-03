import { describe, expect, it } from "vitest";
import { ImageError, readMedia, sniffImage, storeImage, mediaId } from "@/lib/admin/media";
import { MAX_IMAGE_BYTES, emptyProduct, type ProductForm, type SaveProductResult } from "@/lib/admin/product-form";
import { productSchema } from "@/lib/admin/product-input";
import { getProductForm, lowStockItems, saveProduct } from "@/lib/admin/products";
import { updateSettings } from "@/lib/admin/settings";
import { slugify } from "@/lib/admin/slug";
import { getProduct } from "@/lib/catalog";
import { db } from "@/lib/db";
import { createOrder, setOrderStatus } from "@/lib/orders";
import { getSettings } from "@/lib/settings";
import { checkoutSchema } from "@/lib/validation";
import { useTestStore } from "./admin-helpers";

useTestStore();

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const WEBP = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");

const draft = (over: Partial<ProductForm> = {}): ProductForm => ({
  ...emptyProduct(50), name: "Test Clip", slug: "test-clip", category: "hair", price: "150",
  summary: "A clip.", description: "A small clip.", details: "One\n\n Two ", ...over,
});

const ok = (result: SaveProductResult) => {
  if (!result.ok) throw new Error(`${result.message} ${JSON.stringify(result.errors)}`);
  return result;
};

const errorsOf = (over: object) => {
  const result = productSchema.safeParse({ ...draft(), ...over });
  return result.success ? [] : result.error.issues.map((i) => i.path.join("."));
};

const buy = (variantId: string, qty: number, key: string) =>
  createOrder(checkoutSchema.parse({
    customerName: "Test Shopper", phone: "01712345678", district: "Dhaka", zone: "dhaka",
    address: "House 1, Road 2, Dhanmondi", paymentMethod: "cod", lines: [{ variantId, qty }], idempotencyKey: `admin-${key}`,
  }));

const BAG = "buckle-saddle-bag";
const bagForm = async () => (await getProductForm(BAG))!;
const bagStock = async () => (await getProduct(BAG))!.variants[0].stock;
const withStock = (form: ProductForm, stock: string): ProductForm => ({
  ...form, variants: form.variants.map((v, i) => (i === 0 ? { ...v, stock } : v)),
});

describe("product details", () => {
  it("rejects bad prices, addresses and categories", () => {
    expect(errorsOf({})).toEqual([]);
    for (const price of ["", "0", "-5", "12.5", "abc", "1e3", "2000000"]) expect(errorsOf({ price }), price).toContain("price");
    expect(errorsOf({ compareAt: "150" })).toContain("compareAt");
    expect(errorsOf({ compareAt: "200" })).toEqual([]);
    expect(errorsOf({ slug: "Not OK!" })).toContain("slug");
    expect(errorsOf({ category: "shoes" })).toContain("category");
    expect(errorsOf({ name: " " })).toContain("name");
  });

  it("reads Bangla digits and grouped numbers", () => {
    const parsed = productSchema.parse(draft({ price: "১,৪৫০" }));
    expect(parsed.price).toBe(1450);
    expect(parsed.details).toEqual(["One", "Two"]);
  });

  it("requires a name and colour on every option, and calls a lone plain one Standard", () => {
    const option = { id: null, name: "Red", swatch: "#ff0000", image: null, stock: "1", loadedStock: null };
    expect(errorsOf({ variants: [option, { ...option, name: "red" }] })).toContain("variants.1.name");
    expect(errorsOf({ variants: [option, { ...option, name: "Blue", swatch: null }] })).toContain("variants.1.swatch");
    expect(errorsOf({ variants: [{ ...option, swatch: "red;}" }] })).toContain("variants.0.swatch");
    expect(errorsOf({ variants: [{ ...option, image: "/elsewhere.png" }] })).toContain("variants.0.image");
    expect(errorsOf({ variants: [] })).toContain("variants");
    expect(productSchema.parse(draft({ variants: [{ ...option, name: "x", swatch: null }] })).variants[0].name).toBe("Standard");
  });

  it("makes web addresses from names", () => expect(slugify("  Rina's Pavé Ring (2 pcs) ")).toBe("rinas-pave-ring-2-pcs"));
});

describe("saving products", () => {
  it("creates a product the shop can show", async () => {
    const src = await storeImage(PNG);
    const saved = ok(await saveProduct(draft({ images: [{ src, alt: "", kind: "photo" }] })));
    const live = (await getProduct("test-clip"))!;
    expect(live.id).toBe(saved.product.id);
    expect(live.variants).toMatchObject([{ name: "Standard", swatch: null, stock: 0 }]);
    expect(live.images[0].alt).toBe("Test Clip, photographed by the shop");
  });

  it("refuses a taken web address, and invents one for a Bangla-only name", async () => {
    expect(await saveProduct(draft({ slug: BAG }))).toMatchObject({ ok: false, errors: { slug: expect.any(String) } });
    const bangla = ok(await saveProduct(draft({ name: "গোলাপ ফুল", slug: "" })));
    expect(bangla.product.slug).toMatch(/^item-[a-f0-9]+$/);
    ok(await saveProduct(draft({ name: "Buckle Saddle Bag", slug: "" })));
  });

  it("refuses pictures that were never uploaded", async () => {
    for (const src of ["https://example.com/x.png", "/api/media/0123456789abcdef0123456789abcdef", "javascript:alert(1)"]) {
      expect((await saveProduct(draft({ images: [{ src, alt: "", kind: "photo" }] }))).ok, src).toBe(false);
    }
  });

  it("hides a product from shoppers without losing it", async () => {
    ok(await saveProduct({ ...(await bagForm()), active: false }));
    expect(await getProduct(BAG)).toBeNull();
    expect(await bagForm()).toMatchObject({ active: false });
  });
});

describe("editing stock", () => {
  it("leaves stock alone when only other fields change during a sale", async () => {
    const form = await bagForm();
    await buy(form.variants[0].id!, 2, "sale-one");
    const result = ok(await saveProduct({ ...form, price: "1500" }));
    expect(await bagStock()).toBe(6);
    expect(result.notes[0]).toMatch(/It is 6/);
    expect(result.product.variants[0]).toMatchObject({ stock: "6", loadedStock: 6 });
  });

  it("applies the owner's change on top of a sale made meanwhile", async () => {
    const form = await bagForm();
    await buy(form.variants[0].id!, 2, "sale-two");
    const result = ok(await saveProduct(withStock(form, "13"))); // received 5 more
    expect(await bagStock()).toBe(11);
    expect(result.notes[0]).toMatch(/addition of 5.*now 11/);
  });

  it("refuses a change that would go below zero, and saves nothing", async () => {
    const form = await bagForm();
    await buy(form.variants[0].id!, 5, "sale-three");
    const result = await saveProduct({ ...withStock(form, "1"), price: "9999" });
    expect(result).toMatchObject({ ok: false, errors: { "variants.0.stock": expect.stringMatching(/now 3/) } });
    expect((await getProduct(BAG))!.price).toBe(1450);
    expect(await bagStock()).toBe(3);
  });

  it("archives a removed option so old orders still cancel cleanly", async () => {
    const form = await bagForm();
    const gone = form.variants[0].id!;
    const order = await buy(gone, 1, "sale-four");
    const fresh = await bagForm();
    ok(await saveProduct({ ...fresh, variants: fresh.variants.slice(1), removed: [gone] }));
    expect((await getProduct(BAG))!.variants.map((v) => v.id)).not.toContain(gone);
    await setOrderStatus(order.id, "cancelled");
    const { rows } = await (await db()).execute({ sql: "SELECT stock, archived FROM variants WHERE id = ?", args: [gone] });
    expect(rows[0]).toMatchObject({ stock: 8, archived: 1 });
  });

  it("notices options changed in another window", async () => {
    const stale = await bagForm();
    const fresh = await bagForm();
    ok(await saveProduct({ ...fresh, variants: [...fresh.variants, { id: null, name: "Green", swatch: "#00aa00", image: null, stock: "2", loadedStock: null }] }));
    expect(await saveProduct(stale)).toMatchObject({ ok: false, errors: { variants: expect.stringMatching(/another window/) } });
  });

  it("cannot touch another product's option", async () => {
    const form = await bagForm();
    const other = (await getProductForm("pearl-link-bracelet"))!.variants[0];
    expect((await saveProduct({ ...form, variants: [...form.variants, { ...other, name: "Steal", swatch: "#000000", image: null }] })).ok).toBe(false);
  });

  it("lists what is running low", async () => {
    ok(await saveProduct(withStock(await bagForm(), "2")));
    expect(await lowStockItems()).toMatchObject([{ productId: BAG, stock: 2, variantName: "Camel" }]);
  });
});

describe("pictures", () => {
  it("knows image types by their first bytes", () => {
    expect(sniffImage(PNG)).toBe("image/png");
    expect(sniffImage(JPEG)).toBe("image/jpeg");
    expect(sniffImage(WEBP)).toBe("image/webp");
    for (const other of ["<svg onload=alert(1)>", "<!doctype html>", "GIF89a......", "RIFF....WAVE", "\x89PNG"]) {
      expect(sniffImage(new TextEncoder().encode(other)), other).toBeNull();
    }
    expect(sniffImage(new Uint8Array())).toBeNull();
  });

  it("stores the bytes and rejects other or oversized files", async () => {
    const src = await storeImage(JPEG);
    const media = (await readMedia(mediaId(src)!))!;
    expect(media.mime).toBe("image/jpeg");
    expect([...media.data]).toEqual([...JPEG]);
    await expect(storeImage(new TextEncoder().encode("<svg/>"))).rejects.toBeInstanceOf(ImageError);
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1);
    big.set(JPEG);
    await expect(storeImage(big)).rejects.toThrow(/4 MB/);
    expect(await readMedia("../../etc/passwd")).toBeNull();
  });

  it("deletes a removed picture only when no past order shows it", async () => {
    const [kept, dropped] = [await storeImage(PNG), await storeImage(JPEG)];
    const photo = (src: string) => ({ src, alt: "", kind: "photo" as const });
    const created = ok(await saveProduct(draft({ images: [photo(kept), photo(dropped)], variants: [{ ...draft().variants[0], stock: "3" }] })));
    await buy(created.product.variants[0].id!, 1, "picture");
    ok(await saveProduct({ ...created.product, images: [] }));
    expect(await readMedia(mediaId(kept)!)).not.toBeNull(); // the order's thumbnail
    expect(await readMedia(mediaId(dropped)!)).toBeNull();
  });
});

describe("settings", () => {
  const current = async () => {
    const s = await getSettings();
    return { ...s, deliveryDhaka: String(s.deliveryDhaka), deliveryOutside: String(s.deliveryOutside) };
  };

  it("normalises numbers and only takes https links", async () => {
    const result = await updateSettings({ ...(await current()), deliveryDhaka: "৮০", bkashNumber: "+880 1712-345678", facebookUrl: "facebook.com/uhstore" });
    expect(result).toMatchObject({ ok: true, settings: { deliveryDhaka: 80, bkashNumber: "01712345678", facebookUrl: "https://facebook.com/uhstore" } });
    for (const facebookUrl of ["http://facebook.com/x", "javascript:alert(1)", "https://user:pw@evil.example", "my page"]) {
      expect(await updateSettings({ ...(await current()), facebookUrl }), facebookUrl).toMatchObject({ ok: false, errors: { facebookUrl: expect.any(String) } });
    }
    expect(await updateSettings({ ...(await current()), nagadNumber: "123" })).toMatchObject({ ok: false });
    expect((await getSettings()).deliveryDhaka).toBe(80);
  });

  it("keeps at least one way to pay", async () => {
    expect(await updateSettings({ ...(await current()), codEnabled: false })).toMatchObject({ ok: false, errors: { codEnabled: expect.any(String) } });
    expect(await updateSettings({ ...(await current()), codEnabled: false, nagadNumber: "01812345678" })).toMatchObject({ ok: true });
  });
});
