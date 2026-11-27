/** Generador de números aleatorios. Inyectable para que las simulaciones sean reproducibles en pruebas. */
export type Rng = () => number;

/** mulberry32: rápido, con semilla, suficiente para simulación (no criptográfico). */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const defaultRng: Rng = Math.random;

export function pickWeighted<T>(items: readonly T[], weight: (x: T) => number, rng: Rng): T {
  let total = 0;
  for (const x of items) total += weight(x);
  let r = rng() * total;
  for (const x of items) { r -= weight(x); if (r <= 0) return x; }
  return items[items.length - 1]!;
}
