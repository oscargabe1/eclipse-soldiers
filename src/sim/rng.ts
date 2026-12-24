import type { GameState } from './types';

/** mulberry32: el estado del generador vive en `state.rng`, así la simulación es repetible. */
export function random(state: GameState): number {
  state.rng = (state.rng + 0x6d2b79f5) | 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randomInt(state: GameState, n: number): number {
  return Math.floor(random(state) * n);
}
