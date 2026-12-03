"use client";

import { useEffect, useRef, useState } from "react";

/** A swipeable row with previous and next buttons for mouse users. */
export function Rail({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  const track = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });

  const measure = () => {
    const el = track.current!;
    setEdge({ start: el.scrollLeft < 4, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 4 });
  };
  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const move = (direction: 1 | -1) => track.current!.scrollBy({ left: direction * track.current!.clientWidth * 0.8, behavior: "smooth" });

  return (
    <>
      <div className="shell flex items-end justify-between gap-6">
        <div>
          <h2 className="t-1">{title}</h2>
          {intro && <p className="t-lead mt-3 text-muted">{intro}</p>}
        </div>
        <div className="hidden gap-2 md:flex">
          {([-1, 1] as const).map((d) => (
            <button key={d} type="button" onClick={() => move(d)} disabled={d < 0 ? edge.start : edge.end} className="grid size-12 place-items-center rounded-full border border-line transition-colors hover:border-gold disabled:opacity-35" aria-label={d < 0 ? "Scroll back" : "Scroll forward"}>
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d={d < 0 ? "m14 5-7 7 7 7" : "m10 5 7 7-7 7"} /></svg>
            </button>
          ))}
        </div>
      </div>
      <ul ref={track} onScroll={measure} className="rail mt-10">{children}</ul>
    </>
  );
}
