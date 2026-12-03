import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductEditor } from "@/components/admin/ProductEditor";
import { getProductForm } from "@/lib/admin/products";
import { requireAdmin } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Edit product" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ added?: string }> };

export default async function EditProductPage({ params, searchParams }: Props) {
  await requireAdmin();
  const product = await getProductForm((await params).id);
  if (!product) notFound();
  const added = Boolean((await searchParams).added);
  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <Link href="/admin/products" className="link justify-self-start text-[0.95rem]">All products</Link>
        <h1 className="t-2 break-words">{product.name}</h1>
      </div>
      <ProductEditor key={product.id} initial={product} justAdded={added} />
    </div>
  );
}
