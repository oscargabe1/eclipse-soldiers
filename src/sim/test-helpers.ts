import arcosJson from '../../public/assets/mapa-arcos.json';
import { TICK, WORLD_H, WORLD_W } from './config';
import { buildMap, type MapJson } from './map';
import { createGame, step } from './step';
import type { Ammo, GameMap, GameState, Input, SimEvent } from './types';
import { IDLE_INPUT } from './types';

export const arcos = (): GameMap => buildMap(arcosJson as MapJson);

/** Mapa sin obstáculos, con los mismos puntos de reaparición. */
export const emptyMap = (): GameMap => ({ ...arcos(), boxes: [], circles: [] });

export function game(map: GameMap = emptyMap(), seed = 1): GameState {
  return createGame(map, seed);
}

/** Coloca soldados; los que no se indican quedan lejos, arriba a la izquierda y mirando a la pared. */
export function put(state: GameState, ...spots: { x: number; y: number; angle?: number }[]): void {
  state.soldiers.forEach((s, i) => {
    const p = spots[i] ?? { x: 60 + i * 50, y: 40, angle: -Math.PI / 2 };
    s.x = p.x;
    s.y = p.y;
    s.angle = p.angle ?? 0;
  });
}

export const idle = (state: GameState): Input[] => state.soldiers.map((s) => ({ ...IDLE_INPUT, aim: s.angle }));

/** Avanza n pasos. `first` da entradas especiales para el primer paso. */
export function run(state: GameState, n: number, first?: Partial<Input>[]): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < n; i++) {
    const inputs = idle(state);
    if (i === 0 && first) first.forEach((f, j) => Object.assign(inputs[j]!, f));
    all.push(...step(state, inputs, TICK));
  }
  return all;
}

/** Avanza hasta que no queden balas (máximo 20 s). */
export function settle(state: GameState): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < 1200 && state.bullets.length; i++) all.push(...run(state, 1));
  return all;
}

/** Pone una bala directamente en el mundo. */
export function addBullet(state: GameState, x: number, y: number, angle: number, color: Ammo, owner: number): void {
  state.bullets.push({ id: state.nextId++, x, y, dx: Math.cos(angle), dy: Math.sin(angle), color, owner, bounces: 0, t: 0, out: true });
}

export const CENTER = { x: WORLD_W / 2, y: WORLD_H / 2 };
