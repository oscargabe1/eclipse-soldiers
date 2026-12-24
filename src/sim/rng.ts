/** Algo que guarda el estado de un generador al azar (por ejemplo `GameState`). */
export interface RngHolder {
  rng: number;
}

/** mulberry32: el estado del generador vive en `holder.rng`, así la simulación es repetible. */
export function random(holder: RngHolder): number {
  holder.rng = (holder.rng + 0x6d2b79f5) | 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randomInt(holder: RngHolder, n: number): number {
  return Math.floor(random(holder) * n);
}
