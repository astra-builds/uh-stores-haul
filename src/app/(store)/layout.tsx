import { CartDrawer } from "@/components/cart/CartDrawer";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";

// Prices, stock and shop settings are read fresh so owner changes show immediately.
export const dynamic = "force-dynamic";

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="btn btn-gold sr-only z-50 focus:not-sr-only focus:!fixed focus:top-3 focus:left-3">Skip to content</a>
      <Header />
      <main id="main">{children}</main>
      <Footer />
      <CartDrawer />
    </>
  );
}
