import type { Metadata } from "next";
import "./admin.css";

export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s | UH dashboard" },
  robots: { index: false, follow: false },
};

// Everything here depends on who is signed in and what is in the shop right now.
export const dynamic = "force-dynamic";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
