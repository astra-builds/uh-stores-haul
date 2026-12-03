"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { InlineScript } from "./InlineScript";
import { Intro } from "./Intro";

/** Decides before first paint whether to run the moving entrance and the opening. */
const BOOT = `try{var d=document.documentElement,m=!matchMedia("(prefers-reduced-motion: reduce)").matches;
d.dataset.motion=m&&window.WebGL2RenderingContext?"full":"static";d.dataset.stage="velvet";
if(m&&!sessionStorage.getItem("uh-intro")&&!location.hash){d.dataset.intro="play";sessionStorage.setItem("uh-intro","1")}}catch(e){}`;

export function Gate({ children }: { children: React.ReactNode }) {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const hero = useRef<HTMLDivElement>(null);
  const middle = useRef<HTMLParagraphElement>(null);
  const portal = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    // Held for the life of the effect: React empties refs before cleanup runs, and a frame can land in between.
    const gate = section.current!;
    const canvasEl = canvas.current!;
    const heroEl = hero.current!;
    const middleEl = middle.current!;
    const portalEl = portal.current!;
    if (!root.dataset.motion) {
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      root.dataset.motion = calm || !window.WebGL2RenderingContext ? "static" : "full";
    }

    let frameId = 0;
    let disposed = false;
    let cleanupScene = () => {};

    const setStage = (stage: "velvet" | "passing" | null) => {
      if (root.dataset.intro === "play") return;
      if (!stage) delete root.dataset.stage;
      else if (root.dataset.stage !== stage) root.dataset.stage = stage;
    };

    // Without motion the header only needs to know whether the velvet is still behind it.
    const onStaticScroll = () => {
      if (root.dataset.motion === "full") return;
      setStage(heroEl.getBoundingClientRect().bottom > 76 ? "velvet" : null);
    };
    window.addEventListener("scroll", onStaticScroll, { passive: true });
    onStaticScroll();

    const fallBack = () => {
      root.dataset.motion = "static";
      portalEl.removeAttribute("style");
      portalEl.inert = false;
      onStaticScroll();
    };

    if (root.dataset.motion === "full") {
      import("./rings-scene")
        .then(({ createRingsScene, ringsRamp: ramp }) => {
          if (disposed) return;
          const el = canvasEl;
          const scene = createRingsScene(el);
          let visible = true;
          let started = 0;
          let smooth = -1;
          let last = 0;

          const resize = () => scene.resize(el.clientWidth, el.clientHeight);
          resize();
          const sizes = new ResizeObserver(resize);
          sizes.observe(el);

          const onPointer = (e: PointerEvent) => {
            if (e.pointerType === "mouse") scene.setPointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
          };
          window.addEventListener("pointermove", onPointer, { passive: true });

          const tick = (ms: number) => {
            frameId = requestAnimationFrame(tick);
            if (!visible) return;
            started ||= ms;
            const rect = gate.getBoundingClientRect();
            const travel = Math.max(1, rect.height - el.clientHeight);
            const target = Math.min(1, Math.max(0, -rect.top / travel));
            // Ease towards the scroll position so wheel steps feel like a camera, not a slideshow.
            // Timed rather than per frame, so slow phones keep up with the finger just as quickly.
            const ease = 1 - Math.exp(-Math.min(0.25, (ms - (last || ms - 16)) / 1000) * 9);
            last = ms;
            smooth = smooth < 0 || Math.abs(target - smooth) > 0.45 ? target : smooth + (target - smooth) * ease;
            const p = Math.abs(target - smooth) < 0.0005 ? target : smooth;

            const frame = scene.render(p, (ms - started) / 1000);
            const w = el.clientWidth;
            const h = el.clientHeight;

            const leaving = ramp(0.03, 0.17, p);
            const h1 = heroEl;
            h1.style.opacity = String(1 - leaving);
            h1.style.transform = `translate3d(0, ${leaving * -60}px, 0)`;
            h1.style.visibility = leaving >= 1 ? "hidden" : "visible";

            const mid = middleEl;
            mid.style.opacity = String(ramp(0.22, 0.32, p) * (1 - ramp(0.41, 0.47, p)));
            mid.style.scale = String(0.92 + ramp(0.22, 0.47, p) * 0.14);

            const door = portalEl;
            const full = Math.hypot(Math.max(frame.x, w - frame.x), Math.max(frame.y, h - frame.y)) + 4;
            const radius = p > 0.815 ? full : Math.min(full, frame.radius);
            door.style.opacity = String(ramp(0.43, 0.53, p));
            door.style.clipPath = radius >= full ? "none" : `circle(${radius.toFixed(1)}px at ${frame.x.toFixed(1)}px ${frame.y.toFixed(1)}px)`;
            door.style.setProperty("--enter", ramp(0.46, 0.94, p).toFixed(4));
            door.inert = p < 0.72;

            el.style.opacity = String(1 - ramp(0.77, 0.83, p));

            // The header steps aside while the porcelain circle sweeps past it, then returns on porcelain.
            const inside = p > 0.815 || radius >= full;
            const sweeping = !inside && p > 0.45 && frame.y - radius < 76;
            if (rect.bottom <= 76 || inside) setStage(null);
            else setStage(sweeping ? "passing" : "velvet");
          };
          frameId = requestAnimationFrame(tick);

          const seen = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            if (!visible) setStage(null);
          });
          seen.observe(gate);

          const onLost = (e: Event) => {
            e.preventDefault();
            cancelAnimationFrame(frameId);
            fallBack();
          };
          el.addEventListener("webglcontextlost", onLost);
          gate.dataset.live = "true";

          cleanupScene = () => {
            sizes.disconnect();
            seen.disconnect();
            window.removeEventListener("pointermove", onPointer);
            el.removeEventListener("webglcontextlost", onLost);
            scene.dispose();
          };
        })
        .catch(fallBack);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.removeEventListener("scroll", onStaticScroll);
      cleanupScene();
      delete root.dataset.stage;
    };
  }, []);

  const stepInside = () => {
    const gate = section.current!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const full = document.documentElement.dataset.motion === "full";
    const end = full ? gate.offsetTop + gate.offsetHeight - window.innerHeight : portal.current!.getBoundingClientRect().top + window.scrollY - 76;
    window.scrollTo({ top: end, behavior: calm ? "auto" : "smooth" });
  };

  return (
    <>
      <InlineScript html={BOOT} />
      <Intro />
      <section ref={section} className="gate" aria-label="Welcome">
        <div className="gate-stage">
          <div ref={hero} className="gate-hero">
            <div className="gate-still" aria-hidden="true">
              <Image src="/products/blossom-pearl-earrings.webp" alt="" fill sizes="(max-width: 768px) 100vw, 55vw" className="object-cover" />
            </div>
            <div className="shell gate-copy">
              <h1 className="t-hero">Believe in quality.</h1>
              <p className="t-lead mt-6 text-champagne/85">
                Jewellery, flowers for your hair, bags and little luxuries from UH Store&apos;s Haul, delivered anywhere in Bangladesh.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link href="/shop" className="btn btn-gold">Shop the collection</Link>
                <button type="button" onClick={stepInside} className="btn btn-line text-champagne">Step inside</button>
              </div>
            </div>
          </div>
          <canvas ref={canvas} className="gate-canvas" aria-hidden="true" />
          <p ref={middle} className="gate-middle font-display" aria-hidden="true">Small things that finish the whole look.</p>
          <div ref={portal} className="gate-portal">{children}</div>
        </div>
      </section>
    </>
  );
}
