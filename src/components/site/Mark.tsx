import { useId } from "react";

/** The two tilted rings from the logo, drawn for small sizes. */
export function Mark({ className = "" }: { className?: string }) {
  const gold = useId();
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true" fill="none">
      <defs>
        <linearGradient id={gold} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8a6236" />
          <stop offset="0.45" stopColor="#ecd4a2" />
          <stop offset="1" stopColor="#a77a42" />
        </linearGradient>
      </defs>
      <ellipse cx="17" cy="23" rx="14" ry="8.5" transform="rotate(-24 17 23)" stroke={`url(#${gold})`} strokeWidth="2.6" />
      <ellipse cx="23" cy="17" rx="14" ry="8.5" transform="rotate(-24 23 17)" stroke={`url(#${gold})`} strokeWidth="2.6" />
    </svg>
  );
}
