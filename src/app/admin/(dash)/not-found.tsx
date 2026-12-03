import Link from "next/link";

export default function NotFound() {
  return (
    <div className="panel adm-empty">
      <h1 className="t-3">That page is not here</h1>
      <p className="hint">The order or product may have been removed, or the address has a typo.</p>
      <Link href="/admin" className="link">Go to the overview</Link>
    </div>
  );
}
