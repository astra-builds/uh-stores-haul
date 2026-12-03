import type { Product, Variant } from "@/lib/types";

export const toCartLine = (product: Product, variant: Variant) => ({
  variantId: variant.id,
  slug: product.slug,
  name: product.name,
  variantName: variant.swatch ? variant.name : null,
  price: product.price,
  image: variant.image ?? product.images[0]?.src ?? "",
  max: variant.stock,
});
