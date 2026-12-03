import Link from "next/link";
import { NavLinks } from "@/components/admin/NavLinks";
import { Mark } from "@/components/site/Mark";
import { requireAdmin } from "@/lib/admin/session";
import { signOutAction } from "./actions";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="adm">
      <a href="#main" className="btn btn-gold btn-sm sr-only z-50 focus:not-sr-only focus:!fixed focus:top-3 focus:left-3">Skip to content</a>
      <header className="adm-bar">
        <Link href="/admin" className="adm-brand">
          <Mark className="size-8" />
          <span>Shop dashboard</span>
        </Link>
        <NavLinks />
        <div className="adm-bar-end">
          <Link href="/" target="_blank" className="adm-bar-link">View shop</Link>
          <form action={signOutAction}>
            <button type="submit" className="adm-bar-link">Sign out</button>
          </form>
        </div>
      </header>
      <main id="main" className="adm-main">{children}</main>
    </div>
  );
}
