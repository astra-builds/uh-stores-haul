import Link from "next/link";

export default function NotFound() {
  return (
    <div className="shell grid min-h-[70svh] place-content-center justify-items-center gap-5 pt-28 pb-20 text-center">
      <h1 className="t-1">That page has slipped away</h1>
      <p className="t-lead text-muted">The piece may have sold out or the link may be old. The rest of the shop is waiting.</p>
      <Link href="/shop" className="btn btn-primary">Browse the shop</Link>
    </div>
  );
}
