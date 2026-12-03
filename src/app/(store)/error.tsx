"use client";

export default function StoreError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="shell grid min-h-[70svh] place-content-center justify-items-center gap-5 pt-28 pb-20 text-center">
      <h1 className="t-2">This page did not load</h1>
      <p className="t-lead text-muted">Your bag is safe. Try loading the page again in a moment.</p>
      <button type="button" className="btn btn-primary" onClick={reset}>Try again</button>
    </div>
  );
}
