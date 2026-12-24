import { overlapsObstacle } from '../sim/collision';
import type { GameMap } from '../sim/types';

/** Cuadrícula de 16 px para que los NPC rodeen obstáculos. */
export const CELL = 16;
/** Radio con el que una celda se considera bloqueada. */
const CLEARANCE = 19;

export interface Grid {
  w: number;
  h: number;
  blocked: Uint8Array;
}

const grids = new WeakMap<GameMap, Grid>();

export function gridFor(map: GameMap): Grid {
  let grid = grids.get(map);
  if (!grid) {
    const w = Math.floor(map.width / CELL);
    const h = Math.floor(map.height / CELL);
    const blocked = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      blocked[i] = overlapsObstacle(map, ((i % w) + 0.5) * CELL, (Math.floor(i / w) + 0.5) * CELL, CLEARANCE) ? 1 : 0;
    }
    grids.set(map, (grid = { w, h, blocked }));
  }
  return grid;
}

export function cellOf(grid: Grid, x: number, y: number): number {
  const cx = Math.max(0, Math.min(grid.w - 1, Math.floor(x / CELL)));
  const cy = Math.max(0, Math.min(grid.h - 1, Math.floor(y / CELL)));
  return cy * grid.w + cx;
}

/** Distancias en pasos hacia (tx, ty) con búsqueda en anchura. -1 = inalcanzable. */
export function distanceField(grid: Grid, tx: number, ty: number): Int16Array {
  const { w, h, blocked } = grid;
  const f = new Int16Array(w * h).fill(-1);
  const start = cellOf(grid, tx, ty);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  queue[tail++] = start;
  f[start] = 0;
  while (head < tail) {
    const i = queue[head++]!;
    const x = i % w;
    const d = f[i]! + 1;
    const next = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
    for (const n of next) {
      if (n >= 0 && n < w * h && f[n]! < 0 && !blocked[n]) {
        f[n] = d;
        queue[tail++] = n;
      }
    }
  }
  return f;
}

const DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** Celdas del camino cuesta abajo en el campo, hasta `hops` pasos, sin cortar esquinas. */
export function pathAhead(grid: Grid, field: Int16Array, from: number, hops = 3): number[] {
  const { w, h } = grid;
  const path: number[] = [];
  let i = from;
  for (let n = 0; n < hops; n++) {
    const x = i % w;
    let best = i;
    for (const [a, c] of DIRS) {
      const m = i + a + c * w;
      if (x + a < 0 || x + a >= w || m < 0 || m >= w * h || field[m]! < 0) continue;
      if (a && c && (field[i + a]! < 0 || field[i + c * w]! < 0)) continue;
      if (field[best]! < 0 || field[m]! < field[best]!) best = m;
    }
    i = best;
    path.push(i);
  }
  return path;
}

export const cellCenter = (grid: Grid, i: number): [number, number] => [
  ((i % grid.w) + 0.5) * CELL,
  (Math.floor(i / grid.w) + 0.5) * CELL,
];
