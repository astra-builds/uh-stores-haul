import type { Metadata } from "next";
import Link from "next/link";
import { ProductEditor } from "@/components/admin/ProductEditor";
import { emptyProduct } from "@/lib/admin/product-form";
import { nextSort } from "@/lib/admin/products";
import { requireAdmin } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Add a product" };

export default async function NewProductPage() {
  await requireAdmin();
  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <Link href="/admin/products" className="link justify-self-start text-[0.95rem]">All products</Link>
        <h1 className="t-2">Add a product</h1>
      </div>
      <ProductEditor initial={emptyProduct(await nextSort())} />
    </div>
  );
}
