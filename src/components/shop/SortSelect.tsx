"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

export function SortSelect({ value }: { value: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  return (
    <label className="flex items-center gap-3">
      <span className="text-muted">Sort by</span>
      <select
        className="input !min-h-11 !w-auto !rounded-full !py-1.5 !pr-8"
        value={value}
        aria-busy={pending}
        onChange={(e) => {
          const next = new URLSearchParams(params);
          if (e.target.value === "featured") next.delete("sort");
          else next.set("sort", e.target.value);
          start(() => router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false }));
        }}
      >
        <option value="featured">Our picks first</option>
        <option value="price-asc">Price, low to high</option>
        <option value="price-desc">Price, high to low</option>
        <option value="name">Name</option>
      </select>
    </label>
  );
}
