import { NPC_NAMES } from './config';

/** `count` nombres distintos de NPC al azar. `randInt(n)` devuelve un entero en [0, n). */
export function pickNpcNames(count: number, randInt: (n: number) => number): string[] {
  const pool = [...NPC_NAMES];
  const out: string[] = [];
  for (let i = 0; i < count && pool.length; i++) out.push(pool.splice(randInt(pool.length), 1)[0]!);
  return out;
}
