import Link from "next/link";
import { SITE } from "@/lib/site";
import { Mark } from "./Mark";

export function Wordmark() {
  return (
    <Link href="/" className="flex items-center gap-2.5 whitespace-nowrap">
      <Mark className="size-9" />
      <span className="font-display text-[1.3rem] leading-none tracking-tight sm:text-[1.45rem]">{SITE.name}</span>
    </Link>
  );
}
