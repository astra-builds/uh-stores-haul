import { z } from "zod";
import { CATEGORY_IDS } from "../types";
import { wholeNumber } from "./input";
import { MAX_IMAGES, MAX_VARIANTS, PLAIN_VARIANT } from "./product-form";
import { slugify } from "./slug";

const text = (min: number, max: number, missing: string) =>
  z.string({ error: missing }).trim().min(min, missing).max(max, `Shorten this to ${max} characters or fewer.`);

const image = z.object({
  src: z.string().min(1).max(200),
  alt: z.string().trim().max(200),
  kind: z.enum(["studio", "photo"], { error: "Say whether this is a shop photo or an illustration." }),
});

const variant = z.object({
  id: z.string().min(1).max(80).nullable(),
  name: z.string().trim().max(40, "Shorten the option name to 40 characters or fewer."),
  swatch: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour for this option.").nullable(),
  image: z.string().max(200).nullable(),
  stock: wholeNumber({ empty: "Enter how many you have, or 0.", min: 0, max: 100_000 }),
  loadedStock: z.number().int().min(0).nullable(),
});

export const productSchema = z
  .object({
    id: z.string().min(1).max(80).nullable(),
    name: text(2, 80, "Enter the product name."),
    slug: z.string().trim().toLowerCase().max(80, "Shorten the web address to 80 characters or fewer."),
    category: z.enum(CATEGORY_IDS, { error: "Choose a category." }),
    price: wholeNumber({ empty: "Enter the price in taka.", min: 1, max: 1_000_000 }),
    compareAt: z.union([
      z.string().trim().length(0).transform(() => null),
      wholeNumber({ empty: "Enter the old price, or leave it empty.", min: 1, max: 1_000_000 }),
    ]),
    summary: text(1, 160, "Write one short line about the product."),
    description: text(1, 3000, "Describe the product."),
    details: z
      .string()
      .max(2000)
      .transform((v) => v.split("\n").map((line) => line.trim()).filter(Boolean))
      .pipe(
        z
          .array(z.string().max(120, "Keep each detail under 120 characters."))
          .max(12, "Keep to 12 details or fewer."),
      ),
    featured: z.boolean(),
    active: z.boolean(),
    sort: wholeNumber({ empty: "Enter a position, such as 0.", min: 0, max: 100_000 }),
    images: z.array(image).max(MAX_IMAGES, `Keep to ${MAX_IMAGES} pictures or fewer.`),
    variants: z.array(variant).min(1, "Keep at least one option.").max(MAX_VARIANTS, `Keep to ${MAX_VARIANTS} options or fewer.`),
    removed: z.array(z.string().min(1).max(80)).max(200),
  })
  .superRefine((data, ctx) => {
    const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
    if (data.compareAt !== null && data.compareAt <= data.price) {
      issue(["compareAt"], "The old price must be higher than the price, or leave it empty.");
    }
    const slug = data.slug;
    if (slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
      issue(["slug"], "Use small letters, numbers and single dashes, like pearl-drop-earrings.");
    }
    const sources = data.images.map((i) => i.src);
    if (new Set(sources).size !== sources.length) issue(["images"], "The same picture is listed twice. Remove one.");

    const plain = data.variants.length === 1 && data.variants[0].swatch === null;
    const names = new Set<string>();
    data.variants.forEach((v, index) => {
      if (!plain) {
        if (!v.name) issue(["variants", index, "name"], "Name this option, for example a colour.");
        if (!v.swatch) issue(["variants", index, "swatch"], "Pick a colour for this option.");
        const key = v.name.toLowerCase();
        if (key && names.has(key)) issue(["variants", index, "name"], "Two options have this name. Change one.");
        names.add(key);
      }
      if (v.image !== null && !sources.includes(v.image)) {
        issue(["variants", index, "image"], "Choose one of this product's pictures.");
      }
      if (v.id !== null && v.loadedStock === null) issue(["variants", index, "stock"], "Reload this page and try again.");
    });
    const ids = [...data.variants.flatMap((v) => (v.id ? [v.id] : [])), ...data.removed];
    if (new Set(ids).size !== ids.length) issue(["variants"], "Reload this page and try again.");
  })
  .transform((data) => ({
    ...data,
    slug: data.slug || slugify(data.name),
    variants:
      data.variants.length === 1 && data.variants[0].swatch === null
        ? [{ ...data.variants[0], name: PLAIN_VARIANT }]
        : data.variants,
  }));

export type ProductData = z.output<typeof productSchema>;
