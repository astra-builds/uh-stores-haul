import type { CartLine } from "@/components/cart/cart-store";
import { formatBDT } from "@/lib/money";

/** Says exactly what moved when the saved bag was brought up to date. */
export function describeBagChanges(before: CartLine[], after: CartLine[]): string[] {
  return before.flatMap((old) => {
    const name = old.variantName ? `${old.name} (${old.variantName})` : old.name;
    const fresh = after.find((l) => l.variantId === old.variantId);
    if (!fresh) return [`${name} has sold out, so we took it out of your bag.`];
    const notes: string[] = [];
    if (fresh.qty < old.qty) notes.push(`Only ${fresh.qty} of ${name} left, so we lowered the quantity.`);
    if (fresh.price !== old.price) notes.push(`${name} is now ${formatBDT(fresh.price)}.`);
    return notes;
  });
}
