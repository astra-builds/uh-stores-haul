import type { CategoryId, ProductImage } from "../types";

/** What the product editor holds and sends back. Numbers stay as typed until the server reads them. */
export type VariantForm = {
  /** null for an option that has not been saved yet. */
  id: string | null;
  name: string;
  swatch: string | null;
  image: string | null;
  stock: string;
  /** The stock figure the form was loaded with, so a save adds or subtracts instead of overwriting. */
  loadedStock: number | null;
};

export type ProductForm = {
  id: string | null;
  name: string;
  slug: string;
  category: CategoryId | "";
  price: string;
  compareAt: string;
  summary: string;
  description: string;
  /** One detail per line. */
  details: string;
  featured: boolean;
  active: boolean;
  sort: string;
  images: ProductImage[];
  variants: VariantForm[];
  /** Saved options the owner removed. They are archived, never deleted. */
  removed: string[];
};

export const PLAIN_VARIANT = "Standard";
export const MAX_IMAGES = 12;
export const MAX_VARIANTS = 30;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export const emptyVariant = (): VariantForm => ({
  id: null, name: PLAIN_VARIANT, swatch: null, image: null, stock: "0", loadedStock: null,
});

export const emptyProduct = (sort: number): ProductForm => ({
  id: null, name: "", slug: "", category: "", price: "", compareAt: "", summary: "", description: "", details: "",
  featured: false, active: true, sort: String(sort), images: [], variants: [emptyVariant()], removed: [],
});

export type SaveProductResult =
  | { ok: true; product: ProductForm; notes: string[] }
  | { ok: false; message: string; errors: Record<string, string> };
