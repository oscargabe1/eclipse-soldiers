import { NpcBrain } from './npc/brain';
import { TICK } from './sim/config';
import { createGame, step } from './sim/step';
import type { GameMap, GameState, Input, SimEvent } from './sim/types';
import { snapshot, type Snapshot } from './render/renderer';

/** Una partida local: el jugador en el lugar 0 y 3 NPC, con paso fijo de 1/60 s. */
export class Match {
  readonly state: GameState;
  readonly playerId = 0;
  prev: Snapshot | null = null;
  /** Tiempo acumulado que falta simular, en segundos (menos de un paso después de `advance`). */
  acc = 0;
  private brains: NpcBrain[];

  constructor(map: GameMap, seed: number) {
    this.state = createGame(map, seed, { npc: [false, true, true, true] });
    this.brains = this.state.soldiers.filter((s) => s.id !== this.playerId).map((s) => new NpcBrain(s.id, seed));
  }

  get over(): boolean {
    return this.state.winner !== null;
  }

  /** Corre los pasos que caben en `dt`. `player` da la entrada del jugador para cada paso. */
  advance(dt: number, player: () => Input): SimEvent[] {
    const events: SimEvent[] = [];
    this.acc += dt;
    while (this.acc >= TICK && !this.over) {
      this.acc -= TICK;
      this.prev = snapshot(this.state);
      const inputs: Input[] = [];
      inputs[this.playerId] = player();
      for (const b of this.brains) inputs[b.id] = b.think(this.state, TICK);
      events.push(...step(this.state, inputs, TICK));
    }
    if (this.over) this.acc = 0;
    return events;
  }

  get alpha(): number {
    return this.acc / TICK;
  }
}
