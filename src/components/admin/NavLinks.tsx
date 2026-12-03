"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const icon = (path: string) => (
  <svg viewBox="0 0 24 24" className="size-[1.4rem]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
);

const LINKS = [
  { href: "/admin", label: "Overview", icon: icon("M4 11 12 4.5 20 11v8.5h-5.5V14h-5v5.5H4Z") },
  { href: "/admin/orders", label: "Orders", icon: icon("M6 3.5h12v17l-3-1.8-3 1.8-3-1.8-3 1.8ZM9 8.5h6M9 12.5h6") },
  { href: "/admin/products", label: "Products", icon: icon("M5.5 8.5h13l-.9 11.5H6.4ZM8.8 10.5V7a3.2 3.2 0 0 1 6.4 0v3.5") },
  { href: "/admin/settings", label: "Settings", icon: icon("M4 7h9m4 0h3M4 17h3m4 0h9M15 4.8v4.4M9 14.8v4.4") },
];

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav className="adm-nav" aria-label="Dashboard">
      {LINKS.map((l) => {
        const current = l.href === "/admin" ? pathname === l.href : pathname.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} aria-current={current ? "page" : undefined}>
            {l.icon}
            <span>{l.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
