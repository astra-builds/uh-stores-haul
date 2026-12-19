# UH Store's Haul

Online shop for a Bangladeshi boutique moving off Facebook: jewellery, hair flowers and bows, bags,
jewellery boxes, tumblers and small accessories. Prices are whole taka. Tagline: "Believe in quality".
The brand name is **UH Store's Haul** (as written on the logo).

## Commands

```bash
npm run dev         # http://localhost:3000
npm run typecheck
npm test            # vitest, uses a throwaway database
npm run build && npm start
```

Environment variables are documented in `.env.example`. The local database is created and seeded on
first request at `data/store.db`.

## Stack

Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, libSQL (`@libsql/client`), zod,
three.js (landing page only). Next 16 docs are in `node_modules/next/dist/docs/`; read them before
using an API from memory (`params` and `searchParams` are Promises, `middleware` is now `proxy`).

## Layout

| Path | What lives there |
| --- | --- |
| `src/lib/` | Domain code. `orders.ts` is the only place that writes orders or moves stock. |
| `src/lib/types.ts` | Shared types and the category, status and payment lists. |
| `src/lib/validation.ts` | zod schemas for anything a shopper submits. |
| `src/lib/payments/` | SSLCommerz client, server-side verification and callback handling. |
| `src/lib/admin/` | Dashboard sessions, order rules, products, pictures, CSV. |
| `src/components/landing/` | The opening and the three.js walk through the ring, and the "mood film" (`MoodFilm.tsx`, timeline and camera in `mood-film.ts`). |
| `src/lib/seed.ts` | Starting catalogue (placeholder prices and stock). |
| `src/app/(store)/` | Shopper pages. Dynamic by default. |
| `src/app/admin/` | Owner dashboard. |
| `src/components/cart/` | The bag: `cart-store.ts` (localStorage) and the drawer. |
| `public/products/` | Studio placeholder renders. `public/products/real/` holds the shop's own photos. |

## Rules that protect money and customers

- Never trust a price, total, stock level or delivery fee from the browser. Recompute on the server.
- Change stock only through `src/lib/orders.ts` (or admin stock editing). Writes go through `writeTx`.
- A gateway payment counts only after server-to-server validation with SSLCommerz, with the amount and
  currency checked. Redirect parameters alone prove nothing.
- An order number is not a credential. Showing order details needs the access token or the phone number.
- Every admin page, action and route checks the admin session itself, not only a layout or proxy.
- The repository is public. Never commit `.env*`, databases, `products.png`, `products2.png`
  (they contain customer chats and parcel labels) or anything with customer data.

## Design

Porcelain shop floor, mulberry velvet and the logo's thick-to-thin gold.

- Colours and type are tokens in `src/app/globals.css`. Use `porcelain`, `pearl`, `velvet`,
  `velvet-soft`, `bronze`, `gold`, `champagne`, `ink`, `muted`, `line`, `hibiscus`. No other hues.
- Display: Bodoni Moda (headings). Body and interface: Anek Bangla (covers Bangla and ৳).
- Prices and totals use `.price` (Anek), never Bodoni: its hairline diagonal makes a 4 read as a 1.
  Small serif text uses `.serif-small`.
- Reuse `.shell`, `.t-1/.t-2/.t-3`, `.btn-*`, `.input`, `.field`, `.panel`, `.tray`, `.link`.
- Gold `#a97e45` is for borders and large type. Small text uses `ink`, `bronze` or `muted`.
- Two showpieces: the 3D rings on the landing page, and the mood film under "A compartment for every mood" (one picture, a camera that visits five pieces). Keep everything else quiet.
- The mood film runs off one scroll loop that writes to a canvas; nothing goes through React state while scrolling. Stops are listed in `STOPS` (`mood-film.ts`); each shows the shop's closest real product, with its own picture and live price, because the model's styling pieces are illustrative. The picture is `public/film/mood-portrait.webp` and is AI-made; keep it labelled.
- Avoid: all-caps labels, eyebrow text above headings, one-word colour accents in headlines, arrows
  on buttons, middle-dot strings, identical rounded cards with grey shadows, fade-up on every section.
- Copy is plain and specific, sentence case. A button names what happens; errors say how to fix it.
- Responsive from 360px, visible keyboard focus, reduced motion respected.
- Studio renders are labelled as illustrations wherever a shopper could mistake them for photos.
- Do not invent claims: no materials, reviews, discounts or guarantees the owner has not confirmed.

## Git

Work lands as pull requests to `github.com/astra-builds/uh-stores-haul`, one per checkpoint.
Branches are stacked (each PR is based on the previous checkpoint) so merge them in order.
