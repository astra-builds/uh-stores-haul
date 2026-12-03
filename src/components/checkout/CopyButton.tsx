"use client";

import { useState } from "react";

export function CopyButton({ value, label, className = "btn btn-line btn-sm" }: { value: string; label: string; className?: string }) {
  const [result, setResult] = useState("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setResult("Copied");
    } catch {
      // Some in-app browsers refuse clipboard access; the value is on screen to copy by hand.
      setResult("Hold the text to copy it");
    }
    setTimeout(() => setResult(""), 2500);
  };
  return (
    <button type="button" className={className} onClick={copy}>
      <span aria-live="polite">{result || label}</span>
    </button>
  );
}
