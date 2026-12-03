import Link from "next/link";

export default function NotFound() {
  return (
    <main className="shell grid min-h-svh place-content-center justify-items-center gap-5 text-center">
      <h1 className="t-1">That page does not exist</h1>
      <Link href="/" className="btn btn-primary">Go to the front of the shop</Link>
    </main>
  );
}
