export const CATEGORIES = [
  { id: "bangles", name: "Bangles & bracelets", blurb: "Slim stacks, pearls and amber waves" },
  { id: "rings", name: "Rings", blurb: "Twists, pavé loops and stacking sets" },
  { id: "earrings", name: "Earrings", blurb: "Pearl drops that catch the light" },
  { id: "hair", name: "Flowers, pins & bows", blurb: "Blooms and ribbons for your hair" },
  { id: "bags", name: "Bags", blurb: "Shoulder and saddle bags for every day" },
  { id: "organisers", name: "Boxes & pouches", blurb: "A place for every little thing" },
  { id: "drinkware", name: "Tumblers", blurb: "Floral, with a handle and a straw" },
  { id: "accessories", name: "Little extras", blurb: "Useful things in cheerful colours" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as [CategoryId, ...CategoryId[]];

/** "studio" is a placeholder render; "photo" is a real photo from the shop's own page. */
export type ProductImage = { src: string; alt: string; kind: "studio" | "photo" };

export type Variant = {
  id: string;
  name: string;
  /** CSS colour for the swatch dot, or null for single-option products. */
  swatch: string | null;
  /** Image shown when this option is picked. */
  image: string | null;
  stock: number;
};

export type Product = {
  id: string;
  slug: string;
  name: string;
  category: CategoryId;
  /** Whole taka. */
  price: number;
  compareAt: number | null;
  summary: string;
  description: string;
  details: string[];
  images: ProductImage[];
  featured: boolean;
  active: boolean;
  sort: number;
  variants: Variant[];
};

export const ZONES = ["dhaka", "outside"] as const;
export type Zone = (typeof ZONES)[number];

export const PAYMENT_METHODS = ["cod", "bkash", "nagad", "sslcommerz"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const ORDER_STATUSES = ["pending", "confirmed", "packed", "shipped", "delivered", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * unpaid   - cash on delivery, money not collected yet
 * awaiting - sent to the online gateway, no result yet
 * review   - customer sent a bKash/Nagad transaction ID the owner must check
 * paid     - money confirmed
 * failed   - gateway failed or cancelled
 * refunded - owner returned the money
 */
export const PAYMENT_STATUSES = ["unpaid", "awaiting", "review", "paid", "failed", "refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export type OrderItem = {
  productId: string;
  variantId: string;
  slug: string;
  name: string;
  variantName: string | null;
  image: string;
  unitPrice: number;
  qty: number;
};

export type Order = {
  id: string;
  accessToken: string;
  customerName: string;
  phone: string;
  email: string | null;
  address: string;
  district: string;
  zone: Zone;
  note: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  subtotal: number;
  deliveryFee: number;
  total: number;
  /** Transaction ID typed by the customer (bKash/Nagad) or returned by the gateway. */
  trxId: string | null;
  gatewayTranId: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
};

export type StoreSettings = {
  deliveryDhaka: number;
  deliveryOutside: number;
  etaDhaka: string;
  etaOutside: string;
  /** Empty string hides the payment option. */
  bkashNumber: string;
  nagadNumber: string;
  codEnabled: boolean;
  supportPhone: string;
  supportEmail: string;
  whatsappNumber: string;
  facebookUrl: string;
  announcement: string;
};
