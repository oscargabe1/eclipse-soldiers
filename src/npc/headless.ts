import { TICK } from '../sim/config';
import { createGame, step } from '../sim/step';
import type { GameMap, GameState, Input } from '../sim/types';
import { NpcBrain } from './brain';

export interface MatchResult {
  state: GameState;
  seconds: number;
  /** Para cada soldado, la racha más larga (s) queriendo caminar sin poder moverse. */
  stuck: number[];
}

/** Partida completa de 4 NPC sin dibujar. */
export function runNpcMatch(map: GameMap, seed: number, maxSeconds = 900): MatchResult {
  const state = createGame(map, seed, { npc: [true, true, true, true] });
  const brains = state.soldiers.map((s) => new NpcBrain(s.id, seed));
  const streak = state.soldiers.map(() => 0);
  const stuck = state.soldiers.map(() => 0);
  const maxTicks = Math.round(maxSeconds / TICK);
  while (state.winner === null && state.tick < maxTicks) {
    const before = state.soldiers.map((s) => [s.x, s.y] as const);
    const inputs: Input[] = brains.map((b) => b.think(state, TICK));
    step(state, inputs, TICK);
    state.soldiers.forEach((s, i) => {
      const [x, y] = before[i]!;
      const wants = inputs[i]!.moveX !== 0 || inputs[i]!.moveY !== 0;
      const moved = Math.hypot(s.x - x, s.y - y);
      streak[i] = s.alive && wants && moved < 0.1 ? streak[i]! + 1 : 0;
      stuck[i] = Math.max(stuck[i]!, streak[i]! * TICK);
    });
  }
  return { state, seconds: state.time, stuck };
}
