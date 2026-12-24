/**
 * Partida en línea vista desde un navegador.
 * - El soldado propio (y sus balas) se predice: parte del último estado oficial y vuelve a aplicar
 *   los `Input` que el servidor aún no confirma.
 * - Los demás se dibujan unos 100 ms atrás, interpolando entre dos estados oficiales.
 * - Los eventos del servidor se muestran cuando el dibujo llega a su paso.
 */
import { TICK } from '../sim/config';
import { step, wrapAngle } from '../sim/step';
import { IDLE_INPUT, type Bullet, type GameMap, type GameState, type Input, type SimEvent, type Soldier } from '../sim/types';
import { cloneState, fromWire, type SnapMsg } from './protocol';

/** Retraso de dibujo de los demás, en pasos (6 = 100 ms). */
export const INTERP_DELAY = 6;
/** Si el reloj de dibujo se aleja más que esto del esperado, salta. */
const RESYNC = 20;
const MAX_PENDING = 240;
const MAX_SNAPS = 32;
/** Acciones propias que se muestran al predecirlas, no cuando llegan del servidor. */
const OWN_PREDICTED = new Set<SimEvent['type']>(['fire', 'swap', 'spin', 'denied']);

/** Relojes del soldado que avanzan con el tiempo: se interpolan para que las animaciones no salten. */
const TIMERS = ['spinT', 'swapT', 'meleeT', 'shotT', 'deadT', 'bornT', 'hurtT'] as const;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function lerpSoldier(a: Soldier, b: Soldier | undefined, f: number): Soldier {
  if (!b || f <= 0 || a.alive !== b.alive || Math.hypot(b.x - a.x, b.y - a.y) > 60) return a;
  const s = { ...a, x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), angle: a.angle + wrapAngle(b.angle - a.angle) * f };
  for (const k of TIMERS) if (b[k] >= a[k]) s[k] = lerp(a[k], b[k], f);
  return s;
}

export class NetMatch {
  /** Estado para dibujar: los demás interpolados y el soldado propio predicho. */
  state: GameState;
  /** El render no interpola: `state` ya viene interpolado. */
  readonly prev = null;
  readonly alpha = 1;
  private snaps: GameState[] = [];
  private latestAt = 0;
  private renderTick = -1;
  private predicted: GameState;
  private predPrev: { x: number; y: number } | null = null;
  private pending: { s: number; input: Input }[] = [];
  private queued: [number, SimEvent][] = [];
  private acc = 0;

  constructor(
    private map: GameMap,
    readonly playerId: number,
    first: SnapMsg,
    private sendInput: (i: Input) => number,
    now: number,
  ) {
    const s = fromWire(first.s, map);
    this.predicted = cloneState(s);
    this.state = s;
    this.onSnap(first, now);
  }

  get over(): boolean {
    return this.state.winner !== null;
  }

  /** Llega un estado oficial. `now` en segundos. */
  onSnap(msg: SnapMsg, now: number): void {
    const s = fromWire(msg.s, this.map);
    const latest = this.snaps[this.snaps.length - 1];
    if (latest && s.tick <= latest.tick) return;
    this.snaps.push(s);
    if (this.snaps.length > MAX_SNAPS) this.snaps.shift();
    this.latestAt = now;
    this.queued.push(...msg.e);
    // Predicción: estado oficial + los Input sin confirmar.
    this.pending = this.pending.filter((p) => p.s > msg.ack);
    const me = this.predicted.soldiers[this.playerId];
    this.predPrev = me ? { x: me.x, y: me.y } : null;
    this.predicted = cloneState(s);
    if (s.winner === null) for (const p of this.pending) step(this.predicted, this.inputsFor(p.input), TICK);
  }

  private inputsFor(mine: Input): Input[] {
    return this.predicted.soldiers.map((o) => (o.id === this.playerId ? mine : { ...IDLE_INPUT, aim: o.angle }));
  }

  /** Avanza el reloj local. `player` da la entrada propia de cada paso. Devuelve los eventos a mostrar. */
  advance(dt: number, player: () => Input, now: number): SimEvent[] {
    const out: SimEvent[] = [];
    const latest = this.snaps[this.snaps.length - 1]!;
    // Pasos propios, a 60 por segundo.
    this.acc += dt;
    while (this.acc >= TICK) {
      this.acc -= TICK;
      if (latest.winner !== null || this.predicted.winner !== null) continue;
      const input = player();
      const s = this.sendInput(input);
      this.pending.push({ s, input });
      if (this.pending.length > MAX_PENDING) this.pending.shift();
      const me = this.predicted.soldiers[this.playerId]!;
      this.predPrev = { x: me.x, y: me.y };
      for (const e of step(this.predicted, this.inputsFor(input), TICK)) {
        if (OWN_PREDICTED.has(e.type) && 'id' in e && e.id === this.playerId) out.push(e);
      }
    }
    // Reloj de dibujo: unos pasos detrás del último estado oficial.
    const target = latest.tick + (now - this.latestAt) / TICK - INTERP_DELAY;
    if (this.renderTick < 0 || Math.abs(target - this.renderTick) > RESYNC) this.renderTick = target;
    else this.renderTick += dt / TICK + (target - this.renderTick) * Math.min(1, dt * 2);
    this.renderTick = Math.min(this.renderTick, latest.tick);
    // Eventos del servidor que ya tocan.
    const r = this.renderTick;
    const keep: [number, SimEvent][] = [];
    for (const q of this.queued) {
      if (q[0] > r) keep.push(q);
      else {
        const e = q[1];
        if (!(OWN_PREDICTED.has(e.type) && 'id' in e && e.id === this.playerId)) out.push(e);
      }
    }
    this.queued = keep;
    this.state = this.view(r);
    return out;
  }

  private view(r: number): GameState {
    let ai = 0;
    for (let i = 0; i < this.snaps.length; i++) if (this.snaps[i]!.tick <= r) ai = i;
    // Los estados viejos ya no hacen falta.
    if (ai > 2) {
      this.snaps.splice(0, ai - 2);
      ai = 2;
    }
    const a = this.snaps[ai]!;
    const b = this.snaps[ai + 1];
    const f = b ? Math.max(0, Math.min(1, (r - a.tick) / (b.tick - a.tick))) : 0;
    if (a.winner !== null) return a;
    const bb = new Map(b?.bullets.map((x) => [x.id, x]));
    const soldiers = a.soldiers.map((s, i) => lerpSoldier(s, b?.soldiers[i], f));
    const others: Bullet[] = a.bullets
      .filter((x) => x.owner !== this.playerId)
      .map((x) => {
        const y = bb.get(x.id);
        return y ? { ...x, x: lerp(x.x, y.x, f), y: lerp(x.y, y.y, f) } : x;
      });
    // Soldado propio y sus balas: predichos, suavizados entre el paso anterior y el actual.
    const me = this.predicted.soldiers[this.playerId]!;
    const k = this.acc / TICK;
    const p = this.predPrev;
    soldiers[this.playerId] =
      p && Math.hypot(me.x - p.x, me.y - p.y) < 60 ? { ...me, x: lerp(p.x, me.x, k), y: lerp(p.y, me.y, k) } : me;
    const mine = this.predicted.bullets.filter((x) => x.owner === this.playerId);
    return { ...a, time: lerp(a.time, b?.time ?? a.time, f), soldiers, bullets: [...others, ...mine] };
  }
}
