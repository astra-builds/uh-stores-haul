"use client";

import { cart } from "@/components/cart/cart-store";
import type { Product, Variant } from "@/lib/types";
import { toCartLine } from "./to-cart-line";

export function AddButton({ product, variant, className }: { product: Product; variant: Variant; className?: string }) {
  return (
    <button type="button" className={className} onClick={() => cart.add(toCartLine(product, variant))}>
      Add to bag
    </button>
  );
}
