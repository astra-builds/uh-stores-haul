import type { Client, InStatement } from "@libsql/client";
import type { CategoryId, ProductImage } from "./types";

/**
 * Starting catalogue. Prices, stock levels and descriptions are placeholders for the owner to
 * confirm in /admin. This only runs when the products table is empty.
 */
type SeedProduct = {
  slug: string;
  name: string;
  category: CategoryId;
  price: number;
  compareAt?: number;
  featured?: boolean;
  summary: string;
  description: string;
  details: string[];
  /** Studio placeholder render in /public/products. */
  studio?: string;
  /** Real photos in /public/products/real. */
  photos?: string[];
  variants?: { name: string; swatch: string; image: "studio" | string; stock?: number }[];
  stock?: number;
};

const CATALOG: SeedProduct[] = [
  {
    slug: "pearl-link-bracelet", name: "Pearl Link Bracelet", category: "bangles", price: 450, featured: true,
    summary: "Round pearls on slim links with an easy clasp.",
    description: "A row of round white pearls joined by fine links. Quiet enough for class or office, dressy enough for a wedding.",
    details: ["Faux pearls with silver-tone links", "Lobster clasp"],
    studio: "pearl-link-bracelet", photos: ["pearl-link-bracelet"],
  },
  {
    slug: "honeycomb-bangle", name: "Honeycomb Bangle", category: "bangles", price: 390, featured: true,
    summary: "Small gold facets all the way round.",
    description: "Tiny flat facets sit side by side around the whole bangle, so it flashes each time your wrist turns. Made for stacking.",
    details: ["Gold-tone finish", "Slim stacking width"],
    studio: "honeycomb-bangle", photos: ["honeycomb-bangle"],
  },
  {
    slug: "amber-wave-bangle", name: "Amber Wave Bangle", category: "bangles", price: 420, featured: true,
    summary: "Tortoiseshell amber with a gold wave.",
    description: "A warm amber cuff traced by one winding gold line. Wear it alone with a plain kurti and let it do the talking.",
    details: ["Resin cuff with gold-tone wire", "Open back, easy to slip on"],
    studio: "amber-wave-bangle", photos: ["amber-wave-bangle"],
  },
  {
    slug: "knot-clasp-bangle", name: "Knot Clasp Bangle", category: "bangles", price: 480,
    summary: "A fine gold band tied at the front.",
    description: "A smooth, narrow bangle finished with a small knotted clasp. A simple piece you will reach for daily.",
    details: ["Gold-tone finish", "Front clasp detail"],
    studio: "knot-clasp-bangle", photos: ["knot-clasp-bangle"],
  },
  {
    slug: "solitaire-bar-bangle", name: "Solitaire Bar Bangle", category: "bangles", price: 520,
    summary: "One square stone on a clean gold bar.",
    description: "A single square-cut stone rests on a flat gold band. Understated on its own and sharp in a stack.",
    details: ["Gold-tone finish", "Clear square-cut stone"],
    studio: "solitaire-bar-bangle", photos: ["solitaire-bar-bangle"],
  },
  {
    slug: "pave-slim-bangle", name: "Pavé Slim Bangle", category: "bangles", price: 460,
    summary: "A narrow band with a line of sparkle.",
    description: "A narrow gold-tone bangle with a textured, sparkling front. Photographed in the shop, as it arrives.",
    details: ["Gold-tone finish", "Sparkle-set front"],
    photos: ["pave-slim-bangle"],
  },
  {
    slug: "pave-buckle-ring", name: "Pavé Buckle Ring", category: "rings", price: 350, featured: true,
    summary: "An open buckle loop covered in tiny stones.",
    description: "A bold oval buckle set all over with small clear stones. It reads as a statement ring without being heavy.",
    details: ["Gold-tone finish", "Clear pavé stones"],
    studio: "pave-buckle-ring", photos: ["pave-buckle-ring"],
  },
  {
    slug: "twisted-duo-ring", name: "Twisted Duo Ring", category: "rings", price: 250,
    summary: "Two strands twisted into one band.",
    description: "Silver-tone and gold-tone strands wound together, so it goes with whatever else you are wearing.",
    details: ["Two-tone finish"],
    studio: "twist-ring", photos: ["twist-ring"],
  },
  {
    slug: "double-line-ring", name: "Double Line Ring", category: "rings", price: 280,
    summary: "Two slim lines with a spot of green.",
    description: "A double band with a line of sparkle and a small green accent. Photographed in the shop, as it arrives.",
    details: ["Gold-tone finish", "Green accent stone"],
    photos: ["double-line-ring"],
  },
  {
    slug: "stacking-ring-set", name: "Stacking Ring Set", category: "rings", price: 550,
    summary: "Four slim rings to mix across your fingers.",
    description: "A plain band, a pearl band, a sparkle band and a little flower. Stack them on one finger or share them out.",
    details: ["Set of four", "Gold-tone finish"],
    studio: "stacking-rings",
  },
  {
    slug: "blossom-pearl-drops", name: "Blossom Pearl Drops", category: "earrings", price: 480, featured: true,
    summary: "A sparkling blossom holding a round pearl.",
    description: "Curved hooks lead to a small stone-set blossom with a pearl swinging below. Our favourite for Eid and holud nights.",
    details: ["Gold-tone finish", "Faux pearl drop", "Sold as a pair"],
    studio: "blossom-pearl-earrings", photos: ["blossom-pearl-earrings"],
  },
  {
    slug: "hibiscus-bloom-clip", name: "Hibiscus Bloom Clip", category: "hair", price: 180, featured: true,
    summary: "A full flower that sits right in your hair.",
    description: "A big, soft bloom on a clip. Tuck it beside a bun or pin back one side and you are ready.",
    details: ["Fabric-feel petals", "Sold singly"],
    studio: "hibiscus-clip", photos: ["hibiscus-clip-pink", "lily-clip-red"],
    variants: [
      { name: "Blush pink", swatch: "#f29bb4", image: "studio", stock: 25 },
      { name: "Scarlet", swatch: "#c9141f", image: "lily-clip-red", stock: 18 },
    ],
  },
  {
    slug: "pearl-orchid-clip", name: "Pearl Orchid Clip", category: "hair", price: 220,
    summary: "An orchid with a single pearl at its heart.",
    description: "Shaded orchid petals around one pearl centre. A little drama for a plain outfit.",
    details: ["Fabric-feel petals", "Faux pearl centre", "Sold singly"],
    studio: "orchid-clip", photos: ["orchid-clip-red"],
    variants: [
      { name: "Magenta", swatch: "#b8287a", image: "studio", stock: 20 },
      { name: "Crimson", swatch: "#d4213d", image: "orchid-clip-red", stock: 14 },
    ],
  },
  {
    slug: "blossom-hair-pins", name: "Blossom Hair Pins", category: "hair", price: 250,
    summary: "Five tiny flowers to scatter through a braid.",
    description: "Small blossoms on slim pins in soft shades. Dot them along a braid or around a bun.",
    details: ["Set of five", "Pearl centres"],
    studio: "blossom-pins",
  },
  {
    slug: "ribbon-bow-pearl-tail", name: "Ribbon Bow Pearl Tail", category: "hair", price: 320, featured: true,
    summary: "A layered bow with a beaded tail.",
    description: "A soft double bow that trails a line of beads down your braid or ponytail. Looks styled in under a minute.",
    details: ["Clip fastening", "Beaded tail"],
    studio: "bow-tail-clip", photos: ["bow-clip-black", "bow-clip-ivory"],
    variants: [
      { name: "Black", swatch: "#17141a", image: "studio", stock: 22 },
      { name: "Ivory", swatch: "#f1eadc", image: "bow-clip-ivory", stock: 16 },
    ],
  },
  {
    slug: "buckle-saddle-bag", name: "Buckle Saddle Bag", category: "bags", price: 1450, featured: true,
    summary: "A rounded flap, a polished buckle, a long strap.",
    description: "A neat crossbody with a curved flap and a metal buckle. Room for phone, purse, keys and lipstick.",
    details: ["Faux leather", "Adjustable crossbody strap"],
    studio: "saddle-bag", photos: ["saddle-bag-tan", "saddle-bag-fuchsia"],
    variants: [
      { name: "Camel", swatch: "#b9772f", image: "studio", stock: 8 },
      { name: "Fuchsia", swatch: "#c3175a", image: "saddle-bag-fuchsia", stock: 6 },
    ],
  },
  {
    slug: "pebbled-zip-shoulder-bag", name: "Pebbled Zip Shoulder Bag", category: "bags", price: 1350,
    summary: "Soft grain, gold hardware, zips shut.",
    description: "A slouchy little shoulder bag with a pebbled grain and a zip top. Light to carry all day.",
    details: ["Pebbled faux leather", "Zip top", "Gold-tone hardware"],
    studio: "zip-bag", photos: ["zip-bag-white", "zip-bag-grey"],
    variants: [
      { name: "Ivory", swatch: "#ece7de", image: "studio", stock: 7 },
      { name: "Charcoal", swatch: "#4a4a4c", image: "zip-bag-grey", stock: 7 },
    ],
  },
  {
    slug: "knot-strap-flap-bag", name: "Knot Strap Flap Bag", category: "bags", price: 1550, featured: true,
    summary: "A clean flap bag on a knotted cord strap.",
    description: "A smooth, structured flap with a rounded strap tied off on both sides. It makes plain outfits look planned.",
    details: ["Faux leather", "Knotted shoulder strap"],
    studio: "knot-bag", photos: ["knot-bag-beige", "knot-bag-black"],
    variants: [
      { name: "Beige", swatch: "#b99a6e", image: "studio", stock: 6 },
      { name: "Black", swatch: "#1d1d20", image: "knot-bag-black", stock: 5 },
    ],
  },
  {
    slug: "charm-shoulder-bag", name: "Charm Shoulder Bag", category: "bags", price: 1650,
    summary: "Roomy black shoulder bag with a bear charm.",
    description: "A wider everyday bag with a plush bear hanging from the strap. Fits more than it lets on.",
    details: ["Faux leather", "Detachable bear charm"],
    photos: ["shoulder-bag-black"], stock: 5,
  },
  {
    slug: "large-vanity-pouch", name: "Large Vanity Pouch", category: "organisers", price: 750, featured: true,
    summary: "A deep zip pouch with a top handle.",
    description: "Holds your skincare and makeup upright and zips wide open so you can actually see it. Good for the dresser or a trip.",
    details: ["Wipe-clean faux leather", "Wide zip opening", "Top handle"],
    studio: "vanity-pouch", photos: ["vanity-pouch-white", "vanity-pouch-orange", "vanity-pouch-pink"],
    variants: [
      { name: "Ivory", swatch: "#eee9e1", image: "studio", stock: 12 },
      { name: "Tangerine", swatch: "#d9703f", image: "vanity-pouch-orange", stock: 9 },
      { name: "Blush", swatch: "#eab4b4", image: "vanity-pouch-pink", stock: 11 },
    ],
  },
  {
    slug: "glass-lid-jewellery-box", name: "Glass Lid Jewellery Box", category: "organisers", price: 1250, featured: true,
    summary: "Ring rolls and compartments under a clear lid.",
    description: "Rows for rings and small squares for everything else, all visible through the lid. Your collection, finally in order.",
    details: ["Beige", "Clear lid", "Ring rolls and square compartments"],
    studio: "glass-lid-box", photos: ["glass-lid-box"], stock: 7,
  },
  {
    slug: "travel-jewellery-case", name: "Travel Jewellery Case", category: "organisers", price: 420,
    summary: "A palm-sized zip case for earrings and rings.",
    description: "A compact cube that keeps chains untangled in your handbag or suitcase.",
    details: ["Approx. 10 × 10 × 5 cm", "Zip closure", "Ring rolls and compartments"],
    studio: "travel-case", photos: ["travel-case"], stock: 20,
  },
  {
    slug: "floral-handle-tumbler", name: "Floral Handle Tumbler", category: "drinkware", price: 1150, featured: true,
    summary: "A tall flower-print tumbler with handle and straw.",
    description: "A large tumbler with a comfortable handle and a straw lid, wrapped in flowers. Keeps you company at your desk.",
    details: ["Handle and straw lid", "Floral print"],
    studio: "bloom-tumbler", photos: ["tumbler-blue", "tumbler-mint", "tumbler-pink"],
    variants: [
      { name: "Powder blue", swatch: "#a9c1e4", image: "studio", stock: 10 },
      { name: "Mint", swatch: "#a9d8c4", image: "tumbler-mint", stock: 8 },
      { name: "Blush", swatch: "#e8b3c8", image: "tumbler-pink", stock: 8 },
    ],
  },
  {
    slug: "phone-grip-pad", name: "Phone Grip Pad", category: "accessories", price: 120,
    summary: "Suction pad that holds your phone to a mirror.",
    description: "Stick it to your phone case, press it onto a mirror or tile, and shoot hands-free.",
    details: ["Silicone suction pad", "Adhesive back", "Sold singly"],
    photos: ["grip-pad-colours", "grip-pad-neutrals"],
    variants: [
      { name: "Black", swatch: "#17171a", image: "grip-pad-neutrals", stock: 40 },
      { name: "White", swatch: "#f4f3ef", image: "grip-pad-neutrals", stock: 40 },
      { name: "Clear", swatch: "#d9dcdc", image: "grip-pad-neutrals", stock: 30 },
      { name: "Red", swatch: "#e0252d", image: "grip-pad-colours", stock: 25 },
      { name: "Pink", swatch: "#f08bb0", image: "grip-pad-colours", stock: 25 },
      { name: "Purple", swatch: "#9a2bb0", image: "grip-pad-colours", stock: 25 },
      { name: "Blue", swatch: "#1597d4", image: "grip-pad-colours", stock: 25 },
      { name: "Yellow", swatch: "#f3c718", image: "grip-pad-colours", stock: 25 },
    ],
  },
];

const studioPath = (name: string) => `/products/${name}.webp`;
const photoPath = (name: string) => `/products/real/${name}.webp`;

export function seedStatements(now = new Date().toISOString()): InStatement[] {
  return CATALOG.flatMap((p, index) => {
    const images: ProductImage[] = [];
    if (p.studio) images.push({ src: studioPath(p.studio), alt: p.name, kind: "studio" });
    for (const photo of p.photos ?? []) {
      images.push({ src: photoPath(photo), alt: `${p.name}, photographed by the shop`, kind: "photo" });
    }
    const variants: InStatement[] = (p.variants ?? [{ name: "Standard", swatch: "", image: "", stock: p.stock ?? 15 }]).map(
      (v, i) => ({
        sql: "INSERT INTO variants (id, product_id, name, swatch, image, stock, sort) VALUES (?,?,?,?,?,?,?)",
        args: [
          `${p.slug}--${i}`,
          p.slug,
          v.name,
          v.swatch || null,
          v.image ? (v.image === "studio" ? images[0].src : photoPath(v.image)) : null,
          v.stock ?? 15,
          i,
        ],
      }),
    );
    return [
      {
        sql: `INSERT INTO products (id, slug, name, category, price, compare_at, summary, description, details, images,
              featured, active, sort, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?,?)`,
        args: [
          p.slug, p.slug, p.name, p.category, p.price, p.compareAt ?? null, p.summary, p.description,
          JSON.stringify(p.details), JSON.stringify(images), p.featured ? 1 : 0, index, now,
        ],
      },
      ...variants,
    ];
  });
}

export async function seedCatalog(client: Client): Promise<void> {
  const { rows } = await client.execute("SELECT COUNT(*) AS n FROM products");
  if (Number(rows[0].n) > 0) return;
  try {
    await client.batch(seedStatements(), "write");
  } catch (error) {
    // Another process seeded between our check and our insert.
    if (!/UNIQUE constraint/i.test(String(error))) throw error;
  }
}
