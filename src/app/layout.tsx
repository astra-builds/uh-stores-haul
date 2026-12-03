import type { Metadata, Viewport } from "next";
import { Anek_Bangla, Bodoni_Moda } from "next/font/google";
import { SITE, siteUrl } from "@/lib/site";
import "./globals.css";

const bodoni = Bodoni_Moda({ subsets: ["latin"], axes: ["opsz"], style: ["normal", "italic"], variable: "--font-bodoni", display: "swap" });
// Anek is drawn for Bangla and Latin together, so ৳ and Bangla names sit correctly beside English.
const anek = Anek_Bangla({ subsets: ["latin", "bengali"], variable: "--font-anek", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `${SITE.name}: ${SITE.tagline}`, template: `%s | ${SITE.name}` },
  description: SITE.description,
  openGraph: { siteName: SITE.name, type: "website", locale: "en_BD", images: ["/og.jpg"] },
};

export const viewport: Viewport = { themeColor: "#2a0b18" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${bodoni.variable} ${anek.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
