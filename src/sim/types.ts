export type Ammo = 'white' | 'black';

/** Lo que una persona o un NPC pide en un paso. Las acciones son "se pulsó desde el paso anterior". */
export interface Input {
  /** Dirección de movimiento, cada eje en -1..1. Se normaliza: la diagonal no es más rápida. */
  moveX: number;
  moveY: number;
  /** Ángulo de apuntado en radianes (0 = derecha, y crece hacia abajo). */
  aim: number;
  fire: boolean;
  swap: boolean;
  spin: boolean;
  melee: boolean;
}

export interface Soldier {
  id: number;
  x: number;
  y: number;
  angle: number;
  ammo: Ammo;
  hp: number;
  /** Tiempo acumulado hacia la siguiente vida recuperada. */
  heal: number;
  /** Escudo girado: las mitades están invertidas. */
  flipped: boolean;
  /** Tiempo desde el último giro del escudo. */
  spinT: number;
  /** Tiempo desde el último cambio de munición. */
  swapT: number;
  /** Tiempo desde que empezó el último golpe. */
  meleeT: number;
  /** El golpe actual ya se resolvió. */
  struck: boolean;
  /** Tiempo desde el último disparo. */
  shotT: number;
  vx: number;
  vy: number;
  alive: boolean;
  /** Tiempo muerto, para la reaparición. */
  deadT: number;
  /** Tiempo desde la última reaparición. */
  bornT: number;
  /** Tiempo desde el último daño. */
  hurtT: number;
  kills: number;
  deaths: number;
  /** Segundos acumulados en la colina. */
  hill: number;
}

export interface Bullet {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  color: Ammo;
  owner: number;
  bounces: number;
  /** Tiempo de vuelo. */
  t: number;
  /** Ya salió del escudo de quien la disparó. */
  out: boolean;
}

export interface Box {
  x: number;
  y: number;
  /** Eje largo (cos, sin) en coordenadas de pantalla. */
  c: number;
  s: number;
  halfU: number;
  halfV: number;
}

export interface Circle {
  x: number;
  y: number;
  r: number;
}

export interface GameMap {
  name: string;
  width: number;
  height: number;
  hillX: number;
  hillY: number;
  hillRadius: number;
  boxes: Box[];
  circles: Circle[];
  spawns: { x: number; y: number }[];
}

export interface GameState {
  map: GameMap;
  time: number;
  tick: number;
  rng: number;
  /** Qué lugares son NPC. */
  npc: boolean[];
  soldiers: Soldier[];
  bullets: Bullet[];
  nextId: number;
  /** Soldados vivos dentro de la colina en el último paso. */
  inside: number[];
  winner: number | null;
}

export type SimEvent =
  | { type: 'fire'; id: number; color: Ammo; x: number; y: number }
  | { type: 'bounce'; x: number; y: number; final: boolean }
  | { type: 'block'; id: number; color: Ammo; x: number; y: number }
  | { type: 'damage'; id: number; by: number; melee: boolean; x: number; y: number }
  | { type: 'melee'; id: number; target: number; x: number; y: number }
  | { type: 'swap'; id: number; color: Ammo }
  | { type: 'spin'; id: number }
  | { type: 'denied'; id: number; action: 'swap' | 'spin' }
  | { type: 'wallHit'; id: number; x: number; y: number; speed: number }
  | { type: 'death'; id: number; by: number | null; x: number; y: number }
  | { type: 'respawn'; id: number; x: number; y: number }
  | { type: 'victory'; id: number };

export const IDLE_INPUT: Input = Object.freeze({
  moveX: 0,
  moveY: 0,
  aim: 0,
  fire: false,
  swap: false,
  spin: false,
  melee: false,
});
