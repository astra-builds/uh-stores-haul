/**
 * Slows down guessing of order number and phone pairs. Counts live in this process only, so they
 * reset on restart and are not shared between several servers.
 */
export function createLimiter(options: { max: number; windowMs: number; maxKeys?: number; now?: () => number }) {
  const { max, windowMs, maxKeys = 5000, now = Date.now } = options;
  const hits = new Map<string, number[]>();

  const recent = (key: string) => {
    const kept = (hits.get(key) ?? []).filter((at) => now() - at < windowMs);
    if (kept.length) hits.set(key, kept);
    else hits.delete(key);
    return kept;
  };

  return {
    blocked: (key: string) => recent(key).length >= max,
    /** How many more hits fit in the window. */
    room: (key: string) => max - recent(key).length,
    record(key: string, times = 1) {
      const kept = recent(key);
      // Bounded memory: the oldest keys are forgotten first.
      if (!hits.has(key) && hits.size >= maxKeys) hits.delete(hits.keys().next().value!);
      hits.set(key, [...kept, ...Array<number>(times).fill(now())].slice(-max));
    },
  };
}

const WINDOW = 10 * 60_000;

/** Every lookup from one address. Generous, because mobile networks put many people behind one. */
export const byAddress = createLimiter({ max: 30, windowMs: WINDOW });
/** Wrong guesses against one order number or one phone number, whatever address they come from. */
export const byTarget = createLimiter({ max: 8, windowMs: WINDOW });
