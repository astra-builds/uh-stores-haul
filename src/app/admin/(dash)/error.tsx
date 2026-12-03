"use client";

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="panel adm-empty" role="alert">
      <h1 className="t-3">Something went wrong</h1>
      <p className="hint">Check your internet connection, then try again.</p>
      <button type="button" className="btn btn-primary btn-sm" onClick={reset}>Try again</button>
    </div>
  );
}
