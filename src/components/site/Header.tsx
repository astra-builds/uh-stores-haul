"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cart, useCart } from "@/components/cart/cart-store";
import { Wordmark } from "./Wordmark";

const LINKS = [
  { href: "/shop", label: "Shop all" },
  { href: "/shop?category=bangles", label: "Bangles" },
  { href: "/shop?category=hair", label: "Flowers & bows" },
  { href: "/shop?category=bags", label: "Bags" },
  { href: "/track", label: "Track order" },
];

export function Header({ tracking = true }: { tracking?: boolean }) {
  // Chat orders are not recorded on the site, so there is nothing to track.
  const links = tracking ? LINKS : LINKS.filter((l) => l.href !== "/track");
  const { count } = useCart();
  const pathname = usePathname();
  const menu = useRef<HTMLDialogElement>(null);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => menu.current?.close(), [pathname]);

  return (
    <header className="site-header" data-scrolled={scrolled || undefined}>
      <div className="shell flex h-[4.75rem] items-center justify-between gap-3">
        <Wordmark />
        <nav aria-label="Main" className="hidden gap-8 lg:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="site-nav-link">{l.label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-1">
          <Link href="/shop?search=" className="site-icon" aria-label="Search products">
            <svg viewBox="0 0 24 24" className="size-[1.35rem]" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
          </Link>
          <button type="button" className="site-icon relative" onClick={() => cart.setOpen(true)} aria-label={`Open your bag, ${count} ${count === 1 ? "item" : "items"}`}>
            <svg viewBox="0 0 24 24" className="size-[1.45rem]" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M5.5 8.5h13l-.9 11.5H6.4L5.5 8.5Z" /><path d="M8.8 10.5V7a3.2 3.2 0 0 1 6.4 0v3.5" /></svg>
            {count > 0 && <span className="absolute top-1 right-0.5 grid min-w-[1.15rem] place-items-center rounded-full bg-champagne px-1 text-[0.72rem] leading-[1.15rem] font-semibold text-velvet">{count}</span>}
          </button>
          <button type="button" className="site-icon lg:hidden" onClick={() => menu.current?.showModal()} aria-label="Open menu">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 8h16M4 16h16" /></svg>
          </button>
        </div>
      </div>
      <dialog ref={menu} className="m-0 h-dvh max-h-none w-full max-w-none bg-velvet text-champagne backdrop:bg-velvet" aria-label="Menu">
        <div className="shell flex h-[4.75rem] items-center justify-between">
          <Wordmark />
          <button type="button" className="site-icon" onClick={() => menu.current?.close()} aria-label="Close menu">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <nav aria-label="Menu" className="shell grid gap-2 pt-8">
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => menu.current?.close()} className="serif-small border-b border-champagne/15 py-4 text-3xl">{l.label}</Link>
          ))}
        </nav>
      </dialog>
    </header>
  );
}
