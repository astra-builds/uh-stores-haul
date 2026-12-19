import Image from "next/image";
import Link from "next/link";
import { Gate } from "@/components/landing/Gate";
import { MoodFilm, type MoodItem } from "@/components/landing/MoodFilm";
import { STOPS, pickVariant } from "@/components/landing/mood-film";
import { AddButton } from "@/components/product/AddButton";
import { ProductCard } from "@/components/product/ProductCard";
import { Rail } from "@/components/product/Rail";
import { listProducts } from "@/lib/catalog";
import { formatBDT } from "@/lib/money";
import { availablePaymentMethods } from "@/lib/orders";
import { getSettings } from "@/lib/settings";
import { CATEGORIES, type CategoryId, type Product } from "@/lib/types";

const COVERS: Record<CategoryId, string> = {
  bangles: "/products/honeycomb-bangle.webp",
  rings: "/products/pave-buckle-ring.webp",
  earrings: "/products/blossom-pearl-earrings.webp",
  hair: "/products/hibiscus-clip.webp",
  bags: "/products/saddle-bag.webp",
  organisers: "/products/glass-lid-box.webp",
  drinkware: "/products/bloom-tumbler.webp",
  accessories: "/products/real/grip-pad-colours.webp",
};

const WELCOME = ["amber-wave-bangle", "knot-strap-flap-bag", "pearl-orchid-clip"];

export default async function Home() {
  const [products, settings] = await Promise.all([listProducts(), getSettings()]);
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const featured = products.filter((p) => p.featured);
  const pick = (slugs: string[]) => {
    const found = slugs.flatMap((s) => bySlug.get(s) ?? []);
    return found.length === slugs.length ? found : featured.slice(0, slugs.length);
  };
  const welcome = pick(WELCOME);
  const spotlight = bySlug.get("blossom-pearl-drops") ?? featured[0];
  // A stop whose product is hidden or gone is left out, so the film never points at nothing.
  const moodItems: MoodItem[] = STOPS.flatMap((stop) => {
    const product = bySlug.get(stop.slug);
    return product ? [{ stop, product, variantId: pickVariant(product, stop.variant)?.id ?? null }] : [];
  });
  const categories = CATEGORIES.map((c) => {
    const own = products.filter((p) => p.category === c.id);
    return { ...c, count: own.length, from: Math.min(...own.map((p) => p.price)), cover: own.length ? COVERS[c.id] : null };
  }).filter((c) => c.count > 0);
  const fromShop = products.flatMap((p) => {
    const photo = p.images.find((i) => i.kind === "photo");
    return photo ? [{ product: p, photo }] : [];
  });
  const payAtDoor = availablePaymentMethods(settings).includes("cod");

  const steps = [
    { title: "Fill your bag", body: "Pick colours and quantities, then check out in a minute. No account needed." },
    { title: "We confirm", body: "We check your order and your payment, and call or message you if anything needs a word." },
    { title: "Packed and sent", body: "Your parcel is wrapped, labelled and handed to the courier." },
    {
      title: "At your door",
      body: `Inside Dhaka in ${settings.etaDhaka}, elsewhere in ${settings.etaOutside}.${payAtDoor ? " Pay in cash on arrival if you chose that." : ""}`,
    },
  ];

  return (
    <>
      <Gate>
        <div className="welcome">
          <div>
            <h2 className="t-1">Come on in.</h2>
            <p className="t-lead mx-auto mt-3 text-muted">Everything pretty in one place, priced in taka and sent across Bangladesh.</p>
          </div>
          <div className="welcome-row">
            {welcome.map((p) => (
              <Link key={p.id} href={`/product/${p.slug}`} className="welcome-piece">
                <Image src={p.images[0]?.src ?? COVERS[p.category]} alt={p.name} fill sizes="(max-width: 768px) 36vw, 22rem" className="object-cover" />
              </Link>
            ))}
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/shop" className="btn btn-primary">See all {products.length} pieces</Link>
            <a href="#categories" className="btn btn-line">Browse by category</a>
          </div>
        </div>
      </Gate>

      {moodItems.length >= 3 && <MoodFilm items={moodItems} />}

      <div id="categories" className="mood-sheet">
      <section className="shell py-24 md:py-36">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
          {moodItems.length >= 3 ? <h2 className="t-1 max-w-[12em]">Or browse by category</h2> : <h2 className="t-1 max-w-[12em]">A compartment for every mood</h2>}
          <Link href="/shop" className="link">See everything</Link>
        </div>
        <div className="tray compartments">
          {categories.map((c) => (
            <Link key={c.id} href={`/shop?category=${c.id}`} className="compartment">
              {c.cover && <Image src={c.cover} alt="" fill sizes="(max-width: 900px) 50vw, 42rem" className="object-cover" />}
              <span className="grid gap-0.5 p-4 text-porcelain md:p-6">
                <span className="serif-small text-[1.45rem] leading-tight md:text-[1.9rem]">{c.name}</span>
                <span className="text-sm text-porcelain/85 md:text-base">From {formatBDT(c.from)}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>
      </div>

      <section className="pb-24 md:pb-36" aria-label="Highlights">
        <Rail title="In the spotlight" intro="The pieces we would show you first.">
          {featured.map((p) => <li key={p.id}><ProductCard product={p} sizes="(max-width: 640px) 72vw, 328px" /></li>)}
        </Rail>
      </section>

      {spotlight && <Spotlight product={spotlight} />}

      <section className="shell py-24 md:py-36">
        <h2 className="t-1 max-w-[13em]">From our shelf to your door</h2>
        <ol className="mt-14 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.title} className="step">
              <span className="step-number serif-small" aria-hidden="true">{i + 1}</span>
              <h3 className="t-3 mt-5">{s.title}</h3>
              <p className="mt-2 text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
        <p className="mt-12"><Link href="/delivery" className="link">Delivery charges and payment options</Link></p>
      </section>

      <section className="bg-pearl py-24 md:py-32">
        <div className="shell">
          <h2 className="t-2">Straight from our own camera</h2>
          <p className="mt-3 max-w-xl text-muted">The same pieces, photographed at the shop. Tap one to see it properly.</p>
        </div>
        <ul className="rail mt-10">
          {fromShop.slice(0, 14).map(({ product, photo }) => (
            <li key={product.id} className="!w-auto">
              <Link href={`/product/${product.slug}`} className="group block">
                <span className="relative block aspect-square overflow-hidden rounded-md bg-porcelain">
                  <Image src={photo.src} alt={photo.alt} fill sizes="328px" className="object-cover transition-[scale] duration-1000 group-hover:scale-105" />
                </span>
                <span className="mt-3 flex justify-between gap-3"><span>{product.name}</span><span className="font-medium">{formatBDT(product.price)}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Spotlight({ product }: { product: Product }) {
  const variant = product.variants.find((v) => v.stock > 0);
  return (
    <section className="spotlight bg-velvet text-champagne">
      <div className="relative min-h-[26rem] md:min-h-[44rem]">
        <Image src={product.images[0].src} alt={product.name} fill sizes="(max-width: 768px) 100vw, 50vw" className="object-cover" />
      </div>
      <div className="flex flex-col justify-center px-[clamp(1.25rem,6vw,6rem)] py-16">
        <h2 className="t-1">{product.name}</h2>
        <p className="t-lead mt-5 text-champagne/85">{product.description}</p>
        <p className="price mt-8 text-3xl">{formatBDT(product.price)}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          {variant ? <AddButton product={product} variant={variant} className="btn btn-gold" /> : <span className="btn btn-line opacity-60">Sold out</span>}
          <Link href={`/product/${product.slug}`} className="btn btn-line">See details</Link>
        </div>
      </div>
    </section>
  );
}
