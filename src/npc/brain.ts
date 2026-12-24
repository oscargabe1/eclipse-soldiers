import {
  BODY_RADIUS,
  NPC_AIM_ERROR,
  NPC_ARRIVE,
  NPC_FIRE_CONE,
  NPC_FIRE_MAX,
  NPC_FIRE_MIN,
  NPC_HILL_CHANCE,
  NPC_HILL_SPREAD,
  NPC_LOOK_EVERY,
  NPC_MELEE_PAUSE,
  NPC_MELEE_RANGE,
  NPC_MELEE_RATE,
  NPC_REST_MAX,
  NPC_REST_MIN,
  NPC_RETARGET_MAX,
  NPC_RETARGET_MIN,
  NPC_SIGHT,
  NPC_SPIN_RATE,
  NPC_SWAP_CHANCE,
  NPC_TURN_RATE,
  SWAP_COOLDOWN,
} from '../sim/config';
import { lineClear, overlapsObstacle } from '../sim/collision';
import { random, type RngHolder } from '../sim/rng';
import { isFlying, shieldHalfToward, wrapAngle } from '../sim/step';
import type { GameState, Input, Soldier } from '../sim/types';
import { cellCenter, cellOf, distanceField, gridFor, pathAhead } from './grid';

const TAU = Math.PI * 2;

/** El cuerpo cabe en línea recta desde p hasta (x, y). */
function bodyPathClear(state: GameState, p: Soldier, x: number, y: number): boolean {
  const n = Math.ceil(Math.hypot(x - p.x, y - p.y) / 4);
  for (let i = 1; i <= n; i++) {
    if (overlapsObstacle(state.map, p.x + ((x - p.x) * i) / n, p.y + ((y - p.y) * i) / n, BODY_RADIUS - 1)) return false;
  }
  return true;
}

/**
 * NPC sencillo: lee el estado y produce el mismo `Input` que una persona. Nunca modifica el estado.
 * Su azar sale de su propio generador con semilla, así una partida de NPC es repetible.
 */
export class NpcBrain implements RngHolder {
  rng: number;
  private field: Int16Array | null = null;
  private tx = 0;
  private ty = 0;
  private retarget = 0;
  private rest = 0;
  private look = 0;
  private err = 0;
  private foe: number | null = null;
  private cooldown = 1;
  private wasAlive = true;

  constructor(
    readonly id: number,
    seed: number,
  ) {
    this.rng = (seed ^ Math.imul(id + 1, 0x9e3779b9)) | 0;
  }

  private range(a: number, b: number): number {
    return a + random(this) * (b - a);
  }

  /** Elige destino: casi siempre la colina, si no un punto al azar. */
  private pickGoal(state: GameState): void {
    const { map } = state;
    let x = 0;
    let y = 0;
    for (let n = 0; n < 30; n++) {
      if (random(this) < NPC_HILL_CHANCE) {
        const a = random(this) * TAU;
        const d = random(this) * NPC_HILL_SPREAD;
        x = map.hillX + Math.cos(a) * d;
        y = map.hillY + Math.sin(a) * d;
      } else {
        x = 60 + random(this) * (map.width - 120);
        y = 60 + random(this) * (map.height - 120);
      }
      if (!overlapsObstacle(map, x, y, 20)) break;
    }
    this.tx = x;
    this.ty = y;
    this.field = distanceField(gridFor(map), x, y);
    this.retarget = this.range(NPC_RETARGET_MIN, NPC_RETARGET_MAX);
    this.rest = 0;
  }

  think(state: GameState, dt: number): Input {
    const p = state.soldiers[this.id]!;
    const input: Input = { moveX: 0, moveY: 0, aim: p.angle, fire: false, swap: false, spin: false, melee: false };
    if (!p.alive) {
      this.wasAlive = false;
      return input;
    }
    if (!this.wasAlive) {
      // acaba de reaparecer
      this.wasAlive = true;
      this.field = null;
      this.foe = null;
      this.cooldown = 1;
    }
    if (isFlying(p)) return input;

    this.walk(state, p, dt, input);

    if ((this.look -= dt) < 0) {
      this.look = NPC_LOOK_EVERY;
      this.err = (random(this) - 0.5) * 2 * NPC_AIM_ERROR;
      this.foe = this.nearestVisible(state, p);
    }
    const foe = this.foe !== null ? state.soldiers[this.foe] : undefined;
    const o = foe && foe.alive ? foe : null;
    const want = o
      ? Math.atan2(o.y - p.y, o.x - p.x) + this.err
      : input.moveX || input.moveY
        ? Math.atan2(input.moveY, input.moveX)
        : p.angle;
    const diff = wrapAngle(want - p.angle);
    const turn = NPC_TURN_RATE * dt;
    input.aim = p.angle + Math.max(-turn, Math.min(turn, diff));

    if (o) {
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      if ((this.cooldown -= dt) < 0 && Math.abs(diff) < NPC_FIRE_CONE) {
        this.cooldown = this.range(NPC_FIRE_MIN, NPC_FIRE_MAX);
        // el color que sí entra en el escudo que tiene enfrente
        const good = shieldHalfToward(o, p.x, p.y) === 'white' ? 'black' : 'white';
        if (p.ammo !== good && p.swapT > SWAP_COOLDOWN && random(this) < NPC_SWAP_CHANCE) input.swap = true;
        input.fire = true;
      }
      if (d < NPC_MELEE_RANGE && p.meleeT > NPC_MELEE_PAUSE && random(this) < dt * NPC_MELEE_RATE) input.melee = true;
      if (random(this) < dt * NPC_SPIN_RATE) input.spin = true;
    }
    return input;
  }

  private walk(state: GameState, p: Soldier, dt: number, input: Input): void {
    if (!this.field || (this.retarget -= dt) < 0) this.pickGoal(state);
    if (this.rest > 0) {
      if ((this.rest -= dt) <= 0) this.pickGoal(state);
      return;
    }
    const grid = gridFor(state.map);
    // Va hacia la celda más lejana (hasta 3) a la que el cuerpo llega en línea recta sin rozar una esquina.
    const field = this.field!;
    let from = cellOf(grid, p.x, p.y);
    // Si un empujón lo dejó en una celda sin camino, primero sale a la celda con camino más cercana.
    if (field[from]! < 0) {
      const exit = this.nearestOpenCell(state, p, field);
      if (exit !== null) from = exit;
    }
    const path = field[cellOf(grid, p.x, p.y)]! < 0 ? [from] : pathAhead(grid, field, from);
    let [cx, cy] = cellCenter(grid, path[0]!);
    for (let k = path.length - 1; k > 0; k--) {
      const [x, y] = cellCenter(grid, path[k]!);
      if (bodyPathClear(state, p, x, y)) {
        [cx, cy] = [x, y];
        break;
      }
    }
    if (Math.hypot(this.tx - p.x, this.ty - p.y) < NPC_ARRIVE) this.rest = this.range(NPC_REST_MIN, NPC_REST_MAX);
    const mx = cx - p.x;
    const my = cy - p.y;
    const l = Math.hypot(mx, my);
    if (l > 1) {
      input.moveX = mx / l;
      input.moveY = my / l;
    }
  }

  private nearestOpenCell(state: GameState, p: Soldier, field: Int16Array): number | null {
    const grid = gridFor(state.map);
    const c = cellOf(grid, p.x, p.y);
    const cx = c % grid.w;
    const cy = Math.floor(c / grid.w);
    let best: number | null = null;
    let bestD = Infinity;
    for (let dy = -5; dy <= 5; dy++) {
      for (let dx = -5; dx <= 5; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= grid.w || y >= grid.h) continue;
        const i = y * grid.w + x;
        if (field[i]! < 0) continue;
        const [px, py] = cellCenter(grid, i);
        const d = Math.hypot(px - p.x, py - p.y);
        if (d < bestD && bodyPathClear(state, p, px, py)) {
          best = i;
          bestD = d;
        }
      }
    }
    return best;
  }

  private nearestVisible(state: GameState, p: Soldier): number | null {
    let best: number | null = null;
    let bestD = NPC_SIGHT;
    for (const o of state.soldiers) {
      if (o === p || !o.alive) continue;
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      if (d < bestD && lineClear(state.map, p, o)) {
        best = o.id;
        bestD = d;
      }
    }
    return best;
  }
}
