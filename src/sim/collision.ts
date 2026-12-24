import type { GameMap } from './types';

export interface Point {
  x: number;
  y: number;
}
export type Normal = [number, number];

/**
 * Saca un círculo de radio r del primer obstáculo con el que choca y devuelve la normal de salida.
 * Igual que `walls` de la demo.
 */
export function pushOutOfObstacles(map: GameMap, o: Point, r: number): Normal | null {
  for (const w of map.boxes) {
    const dx = o.x - w.x;
    const dy = o.y - w.y;
    const u = dx * w.c + dy * w.s;
    const v = -dx * w.s + dy * w.c;
    const hu = w.halfU + r;
    const hv = w.halfV + r;
    if (Math.abs(u) < hu && Math.abs(v) < hv) {
      const pu = hu - Math.abs(u);
      const pv = hv - Math.abs(v);
      const su = Math.sign(u) || 1;
      const sv = Math.sign(v) || 1;
      const n: Normal = pu < pv ? [w.c * su, w.s * su] : [-w.s * sv, w.c * sv];
      const d = Math.min(pu, pv);
      o.x += n[0] * d;
      o.y += n[1] * d;
      return n;
    }
  }
  for (const w of map.circles) {
    const dx = o.x - w.x;
    const dy = o.y - w.y;
    const d = Math.hypot(dx, dy) || 1;
    const m = w.r + r - d;
    if (m > 0) {
      const n: Normal = [dx / d, dy / d];
      o.x += n[0] * m;
      o.y += n[1] * m;
      return n;
    }
  }
  return null;
}

/** Hay obstáculo en este punto con este radio (no mueve nada). */
export function overlapsObstacle(map: GameMap, x: number, y: number, r: number): boolean {
  return pushOutOfObstacles(map, { x, y }, r) !== null;
}

/** Rebote en la orilla del mapa: devuelve la normal y deja el punto dentro. */
export function pushInsideRim(map: GameMap, o: Point, r: number): Normal | null {
  const n: Normal | null =
    o.x < r ? [1, 0] : o.x > map.width - r ? [-1, 0] : o.y < r ? [0, 1] : o.y > map.height - r ? [0, -1] : null;
  if (n) {
    o.x = Math.max(r, Math.min(map.width - r, o.x));
    o.y = Math.max(r, Math.min(map.height - r, o.y));
  }
  return n;
}

/** Línea libre de obstáculos entre a y b, muestreada cada 6 px. */
export function lineClear(map: GameMap, a: Point, b: Point): boolean {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6);
  for (let i = 1; i < n; i++) {
    if (overlapsObstacle(map, a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n, 1)) return false;
  }
  return true;
}
