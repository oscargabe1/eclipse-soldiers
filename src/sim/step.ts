import {
  BODY_RADIUS,
  BULLET_BOUNCES,
  BULLET_RADIUS,
  BULLET_SPEED,
  BULLET_SUBSTEPS,
  EPS,
  FIRE_RATE,
  FLYING_SPEED,
  GOAL,
  HEAL_TIME,
  HITBOX_BACK,
  HITBOX_RADIUS,
  LIFE,
  MELEE_ARC,
  MELEE_COOLDOWN,
  MELEE_HIT_AT,
  MELEE_REACH,
  MELEE_WINDOW_END,
  MUZZLE_FORWARD,
  MUZZLE_SIDE,
  NPC_SPEED,
  PLAYER_SPEED,
  PUSH_DECAY,
  PUSH_SPEED,
  PUSH_STOP_SPEED,
  PUSH_WALL_KEEP,
  RESPAWN_TIME,
  RIM_MARGIN,
  SEPARATION,
  SHIELD_BAND_INNER,
  SHIELD_BAND_OUTER,
  SHIELD_EXIT,
  SHIELD_RADIUS,
  SPAWN_FREE_DISTANCE,
  SPIN_COOLDOWN,
  SPIN_DURATION,
  SWAP_COOLDOWN,
} from './config';
import { lineClear, overlapsObstacle, pushInsideRim, pushOutOfObstacles, type Normal } from './collision';
import { randomInt } from './rng';
import type { Ammo, Bullet, GameMap, GameState, Input, SimEvent, Soldier } from './types';

const TAU = Math.PI * 2;
/** Valor "hace mucho" para relojes de recarga: todo está listo. */
const LONG_AGO = 9;

/** Ángulo en -PI..PI. */
export const wrapAngle = (a: number) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;

export interface GameOptions {
  /** Qué lugares son NPC (usan la velocidad de NPC). Por defecto, todos menos el primero. */
  npc?: boolean[];
}

function newSoldier(id: number): Soldier {
  return {
    id,
    x: 0,
    y: 0,
    angle: 0,
    ammo: 'white',
    hp: LIFE,
    heal: 0,
    flipped: false,
    spinT: LONG_AGO,
    swapT: LONG_AGO,
    meleeT: LONG_AGO,
    struck: true,
    shotT: LONG_AGO,
    vx: 0,
    vy: 0,
    alive: true,
    deadT: 0,
    bornT: LONG_AGO,
    hurtT: LONG_AGO,
    kills: 0,
    deaths: 0,
    hill: 0,
  };
}

export function createGame(map: GameMap, seed: number, options: GameOptions = {}): GameState {
  const npc = options.npc ?? [false, true, true, true];
  const state: GameState = {
    map,
    time: 0,
    tick: 0,
    rng: seed | 0,
    npc: [...npc],
    soldiers: npc.map((_, i) => newSoldier(i)),
    bullets: [],
    nextId: 1,
    inside: [],
    winner: null,
  };
  // Al empezar, cada soldado sale de un punto distinto.
  const spawns = [...map.spawns];
  for (let i = spawns.length - 1; i > 0; i--) {
    const j = randomInt(state, i + 1);
    [spawns[i], spawns[j]] = [spawns[j]!, spawns[i]!];
  }
  state.soldiers.forEach((s, i) => {
    const p = spawns[i % spawns.length]!;
    place(state, s, p.x, p.y);
    s.bornT = LONG_AGO;
  });
  return state;
}

export function isNpc(state: GameState, id: number): boolean {
  return state.npc[id] ?? false;
}

// --- Funciones de consulta, compartidas con render y NPC ---

const easeInOut = (k: number) => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k));

/** Ángulo de la mitad blanca del escudo, con la animación de giro. */
export function shieldAngle(s: Soldier): number {
  const k = Math.min(1, s.spinT / SPIN_DURATION);
  return s.angle + (s.flipped ? Math.PI : 0) - (1 - easeInOut(k)) * Math.PI;
}

/** Color de la mitad del escudo de `s` que mira hacia el punto (x, y). */
export function shieldHalfToward(s: Soldier, x: number, y: number): Ammo {
  const t = wrapAngle(Math.atan2(y - s.y, x - s.x) - shieldAngle(s));
  return Math.abs(t) < Math.PI / 2 ? 'white' : 'black';
}

export const isFlying = (s: Soldier) => Math.hypot(s.vx, s.vy) > FLYING_SPEED;

export function muzzle(s: Soldier): [number, number] {
  const c = Math.cos(s.angle);
  const n = Math.sin(s.angle);
  return [s.x + c * MUZZLE_FORWARD - n * MUZZLE_SIDE, s.y + n * MUZZLE_FORWARD + c * MUZZLE_SIDE];
}

// --- Paso de la simulación ---

/** Avanza la partida un paso. `inputs[i]` es la entrada del soldado i. Devuelve los eventos del paso. */
export function step(state: GameState, inputs: readonly Input[], dt: number): SimEvent[] {
  const events: SimEvent[] = [];
  if (state.winner !== null) return events;
  state.time += dt;
  state.tick++;

  for (const s of state.soldiers) {
    s.hurtT += dt;
    s.bornT += dt;
    s.meleeT += dt;
    s.spinT += dt;
    s.swapT += dt;
    s.shotT += dt;
    // Recuperación: corre mientras falte vida; recibir daño no la reinicia.
    if (!s.alive || s.hp >= LIFE) s.heal = 0;
    else if ((s.heal += dt) >= HEAL_TIME - EPS) {
      s.heal = Math.max(0, s.heal - HEAL_TIME);
      s.hp++;
    }
    if (!s.alive) {
      s.deadT += dt;
      if (s.deadT >= RESPAWN_TIME - EPS) respawn(state, s, events);
      continue;
    }
    const input = inputs[s.id];
    if (input) act(state, s, input, dt, events);
    fly(state, s, dt, events);
  }

  for (const s of state.soldiers) if (s.alive) strike(state, s, events);
  separate(state);

  // Colina: suma solo quien esté solo y vivo adentro.
  const { map } = state;
  state.inside = state.soldiers
    .filter((s) => s.alive && Math.hypot(s.x - map.hillX, s.y - map.hillY) < map.hillRadius)
    .map((s) => s.id);
  if (state.inside.length === 1) {
    const s = state.soldiers[state.inside[0]!]!;
    s.hill += dt;
    if (s.hill >= GOAL - EPS) {
      s.hill = GOAL;
      state.winner = s.id;
      events.push({ type: 'victory', id: s.id });
      return events;
    }
  }

  moveBullets(state, dt, events);
  return events;
}

function finite(v: number, fallback: number): number {
  return Number.isFinite(v) ? v : fallback;
}

function act(state: GameState, s: Soldier, input: Input, dt: number, events: SimEvent[]): void {
  s.angle = finite(input.aim, s.angle);
  const flying = isFlying(s);

  if (input.swap) {
    if (s.swapT >= SWAP_COOLDOWN - EPS) {
      s.swapT = 0;
      s.ammo = s.ammo === 'white' ? 'black' : 'white';
      events.push({ type: 'swap', id: s.id, color: s.ammo });
    } else events.push({ type: 'denied', id: s.id, action: 'swap' });
  }
  if (input.spin) {
    if (s.spinT >= SPIN_COOLDOWN - EPS) {
      s.spinT = 0;
      s.flipped = !s.flipped;
      events.push({ type: 'spin', id: s.id });
    } else events.push({ type: 'denied', id: s.id, action: 'spin' });
  }
  if (input.melee && !flying && s.meleeT >= MELEE_COOLDOWN - EPS) {
    s.meleeT = 0;
    s.struck = false;
  }
  if (input.fire && !flying && s.shotT >= FIRE_RATE - EPS) {
    s.shotT = 0;
    fire(state, s, events);
  }

  let mx = Math.max(-1, Math.min(1, finite(input.moveX, 0)));
  let my = Math.max(-1, Math.min(1, finite(input.moveY, 0)));
  const l = Math.hypot(mx, my);
  if (l > 0 && !flying) {
    if (l > 1) {
      mx /= l;
      my /= l;
    }
    const speed = isNpc(state, s.id) ? NPC_SPEED : PLAYER_SPEED;
    s.x += mx * speed * dt;
    s.y += my * speed * dt;
    solid(state.map, s);
  }
}

/** Saca al soldado de los obstáculos y lo deja dentro del barandal. Devuelve la normal del choque. */
function solid(map: GameMap, s: Soldier): Normal | null {
  const a = pushOutOfObstacles(map, s, BODY_RADIUS);
  const b = pushOutOfObstacles(map, s, BODY_RADIUS);
  s.x = Math.max(RIM_MARGIN, Math.min(map.width - RIM_MARGIN, s.x));
  s.y = Math.max(RIM_MARGIN, Math.min(map.height - RIM_MARGIN, s.y));
  return a ?? b;
}

function fire(state: GameState, s: Soldier, events: SimEvent[]): void {
  const { map } = state;
  let [x, y] = muzzle(s);
  // Si la punta queda dentro o detrás de un obstáculo, o fuera del mapa, sale del centro.
  if (x < 4 || x > map.width - 4 || y < 4 || y > map.height - 4 || !lineClear(map, s, { x, y })) {
    x = s.x;
    y = s.y;
  }
  state.bullets.push({
    id: state.nextId++,
    x,
    y,
    dx: Math.cos(s.angle),
    dy: Math.sin(s.angle),
    color: s.ammo,
    owner: s.id,
    bounces: 0,
    t: 0,
    out: false,
  });
  events.push({ type: 'fire', id: s.id, color: s.ammo, x, y });
}

/** Empuje del golpe con freno exponencial; rebota contra obstáculos conservando 35%. */
function fly(state: GameState, s: Soldier, dt: number, events: SimEvent[]): void {
  const v = Math.hypot(s.vx, s.vy);
  if (!v) return;
  const k = (1 - Math.exp(-PUSH_DECAY * dt)) / PUSH_DECAY;
  const n = Math.ceil((v * k) / 6);
  for (let i = 0; i < n; i++) {
    s.x += (s.vx * k) / n;
    s.y += (s.vy * k) / n;
    const h = solid(state.map, s);
    if (h) {
      const q = s.vx * h[0] + s.vy * h[1];
      if (q < 0) {
        s.vx = (s.vx - 2 * q * h[0]) * PUSH_WALL_KEEP;
        s.vy = (s.vy - 2 * q * h[1]) * PUSH_WALL_KEEP;
        events.push({ type: 'wallHit', id: s.id, x: s.x - h[0] * BODY_RADIUS, y: s.y - h[1] * BODY_RADIUS, speed: v });
        break;
      }
    }
  }
  const f = Math.exp(-PUSH_DECAY * dt);
  s.vx *= f;
  s.vy *= f;
  if (Math.hypot(s.vx, s.vy) < PUSH_STOP_SPEED) s.vx = s.vy = 0;
}

/** El golpe conecta a los 0.10 s: quita 1, atraviesa el escudo, empuja y no atraviesa barreras. */
function strike(state: GameState, p: Soldier, events: SimEvent[]): void {
  if (p.struck || p.meleeT < MELEE_HIT_AT - EPS || p.meleeT > MELEE_WINDOW_END) return;
  p.struck = true;
  for (const o of state.soldiers) {
    if (o === p || !o.alive) continue;
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    const t = Math.atan2(o.y - p.y, o.x - p.x);
    if (d > MELEE_REACH || Math.abs(wrapAngle(t - p.angle)) > MELEE_ARC || !lineClear(state.map, p, o)) continue;
    o.vx = Math.cos(t) * PUSH_SPEED;
    o.vy = Math.sin(t) * PUSH_SPEED;
    const x = o.x - Math.cos(t) * 16;
    const y = o.y - Math.sin(t) * 16;
    events.push({ type: 'melee', id: p.id, target: o.id, x, y });
    hurt(state, o, p.id, true, x, y, events);
    if (!o.alive) o.vx = o.vy = 0;
  }
}

function separate(state: GameState): void {
  const list = state.soldiers;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i]!;
      const b = list[j]!;
      if (!a.alive || !b.alive) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const m = (SEPARATION - d) / 2;
      if (m > 0) {
        a.x -= (dx / d) * m;
        a.y -= (dy / d) * m;
        b.x += (dx / d) * m;
        b.y += (dy / d) * m;
        solid(state.map, a);
        solid(state.map, b);
      }
    }
  }
}

function hurt(state: GameState, s: Soldier, by: number, melee: boolean, x: number, y: number, events: SimEvent[]): void {
  s.hp--;
  s.hurtT = 0;
  events.push({ type: 'damage', id: s.id, by, melee, x, y });
  if (s.hp <= 0) kill(state, s, by, events);
}

function kill(state: GameState, s: Soldier, by: number | null, events: SimEvent[]): void {
  if (!s.alive) return;
  s.alive = false;
  s.hp = 0;
  s.deadT = 0;
  s.heal = 0;
  s.vx = s.vy = 0;
  s.deaths++;
  if (by !== null && by !== s.id) {
    const k = state.soldiers[by];
    if (k) k.kills++;
  }
  events.push({ type: 'death', id: s.id, by, x: s.x, y: s.y });
}

function place(state: GameState, s: Soldier, x: number, y: number): void {
  Object.assign(s, {
    x,
    y,
    angle: Math.atan2(state.map.hillY - y, state.map.hillX - x),
    alive: true,
    deadT: 0,
    hp: LIFE,
    heal: 0,
    flipped: false,
    spinT: LONG_AGO,
    swapT: LONG_AGO,
    meleeT: LONG_AGO,
    struck: true,
    shotT: LONG_AGO,
    hurtT: LONG_AGO,
    bornT: 0,
    vx: 0,
    vy: 0,
  } satisfies Partial<Soldier>);
}

/** Reaparece en un punto al azar, prefiriendo los que no tienen un soldado vivo cerca. Conserva la munición. */
function respawn(state: GameState, s: Soldier, events: SimEvent[]): void {
  const all = state.map.spawns;
  const free = all.filter((q) =>
    state.soldiers.every((o) => o === s || !o.alive || Math.hypot(o.x - q.x, o.y - q.y) > SPAWN_FREE_DISTANCE),
  );
  const list = free.length ? free : all;
  const q = list[randomInt(state, list.length)]!;
  place(state, s, q.x, q.y);
  events.push({ type: 'respawn', id: s.id, x: q.x, y: q.y });
}

function moveBullets(state: GameState, dt: number, events: SimEvent[]): void {
  const { map } = state;
  const h = dt / BULLET_SUBSTEPS;
  const keep: Bullet[] = [];
  for (const b of state.bullets) {
    let done = false;
    for (let k = 0; k < BULLET_SUBSTEPS && !done; k++) {
      b.x += b.dx * BULLET_SPEED * h;
      b.y += b.dy * BULLET_SPEED * h;
      b.t += h;
      const owner = state.soldiers[b.owner];
      if (!b.out && (!owner || !owner.alive || Math.hypot(b.x - owner.x, b.y - owner.y) > SHIELD_EXIT)) b.out = true;

      const n = pushOutOfObstacles(map, b, BULLET_RADIUS) ?? pushInsideRim(map, b, BULLET_RADIUS);
      if (n) {
        const final = ++b.bounces > BULLET_BOUNCES;
        events.push({ type: 'bounce', x: b.x, y: b.y, final });
        if (final) {
          done = true;
          break;
        }
        const q = 2 * (b.dx * n[0] + b.dy * n[1]);
        b.dx -= q * n[0];
        b.dy -= q * n[1];
      }

      for (const p of state.soldiers) {
        if (!p.alive) continue;
        // Las propias balas solo dañan después de rebotar y de haber salido del escudo.
        if (p.id === b.owner && !(b.bounces > 0 && b.out)) continue;
        const d = Math.hypot(b.x - p.x, b.y - p.y);
        const incoming = b.dx * (p.x - b.x) + b.dy * (p.y - b.y) > 0;
        if (
          d < SHIELD_RADIUS + SHIELD_BAND_OUTER &&
          d > SHIELD_RADIUS - SHIELD_BAND_INNER &&
          incoming &&
          shieldHalfToward(p, b.x, b.y) === b.color
        ) {
          events.push({ type: 'block', id: p.id, color: b.color, x: b.x, y: b.y });
          done = true;
          break;
        }
        const hx = p.x - Math.cos(p.angle) * HITBOX_BACK;
        const hy = p.y - Math.sin(p.angle) * HITBOX_BACK;
        if (Math.hypot(b.x - hx, b.y - hy) < HITBOX_RADIUS) {
          hurt(state, p, b.owner, false, b.x, b.y, events);
          done = true;
          break;
        }
      }
    }
    if (!done) keep.push(b);
  }
  state.bullets = keep;
}

/** Usado por pruebas y NPC: hay obstáculo en (x, y) con radio r. */
export const blocked = (map: GameMap, x: number, y: number, r: number) => overlapsObstacle(map, x, y, r);
