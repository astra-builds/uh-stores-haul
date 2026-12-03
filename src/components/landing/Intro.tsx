"use client";

import Image from "next/image";
import { useEffect } from "react";

const DURATION = 3200;

const finish = () => {
  const root = document.documentElement;
  delete root.dataset.intro;
};

/** A three-second opening, once per visit: a gold ring draws itself, the logo catches the light. */
export function Intro() {
  useEffect(() => {
    if (document.documentElement.dataset.intro !== "play") return;
    const timer = window.setTimeout(finish, DURATION);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && finish();
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
      finish();
    };
  }, []);

  return (
    <div className="intro" onClick={finish}>
      <div className="intro-centre">
        <svg className="intro-ring" viewBox="0 0 200 200" aria-hidden="true">
          <defs>
            <linearGradient id="intro-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#8a6236" />
              <stop offset="0.5" stopColor="#fbeac4" />
              <stop offset="1" stopColor="#a77a42" />
            </linearGradient>
          </defs>
          <circle cx="100" cy="100" r="97" fill="none" stroke="url(#intro-gold)" strokeWidth="0.9" pathLength="1" />
        </svg>
        <div className="intro-logo">
          <Image src="/brand/logo-champagne.png" alt="UH Store's Haul. Believe in quality." width={544} height={592} priority />
          <span className="intro-sheen" aria-hidden="true" />
        </div>
      </div>
      <button type="button" className="intro-skip" onClick={finish}>Skip intro</button>
    </div>
  );
}
