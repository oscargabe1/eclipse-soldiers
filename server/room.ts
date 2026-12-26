/**
 * Salas del servidor. No sabe de sockets: cada persona es un `Peer` con `send` y `close`,
 * y el tiempo llega como parámetro, así se puede probar sin red.
 */
import { randomBytes, randomInt } from 'node:crypto';
import { NpcBrain } from '../src/npc/brain';
import {
  EMPTY_ROOM_TTL,
  PROTOCOL_VERSION,
  RECONNECT_GRACE,
  SNAP_EVERY,
  decodeInput,
  toWire,
  type ClientMsg,
  type ErrorCode,
  type HelloMsg,
  type LobbyMsg,
  type ServerMsg,
  type WireInput,
} from '../src/net/protocol';
import { PLAYER_SLOTS, TICK } from '../src/sim/config';
import { pickNpcNames } from '../src/sim/names';
import { createGame, step } from '../src/sim/step';
import { IDLE_INPUT, type GameMap, type GameState, type Input, type SimEvent } from '../src/sim/types';
import { displayName } from '../src/ui/names';

export interface Peer {
  send(data: string): void;
  close(): void;
}

const SEATS = PLAYER_SLOTS.length;
export const MAX_ROOMS = 200;
/** `Input` guardados como máximo; si llegan más, se descartan los más viejos. */
const MAX_QUEUE = 8;
/** Pasos sin `Input` en que se repite el último movimiento antes de quedarse quieto. */
const COAST_TICKS = 6;

export class Member {
  peer: Peer | null;
  /** Momento en que se desconectó (segundos del servidor). */
  leftAt = 0;
  queue: { s: number; input: Input }[] = [];
  last: Input = IDLE_INPUT;
  /** Último número de secuencia recibido y último aplicado. */
  received = 0;
  applied = 0;
  starve = 0;

  constructor(
    readonly slot: number,
    readonly name: string,
    readonly token: string,
    peer: Peer,
  ) {
    this.peer = peer;
  }

  send(msg: ServerMsg | string): void {
    this.peer?.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }

  push(s: number, w: WireInput): void {
    if (s <= this.received) return;
    this.received = s;
    this.queue.push({ s, input: decodeInput(w) });
    while (this.queue.length > MAX_QUEUE) {
      // Se descarta el más viejo, pero sus acciones pasan al siguiente para no perder un clic.
      const old = this.queue.shift()!.input;
      const next = this.queue[0]!.input;
      next.fire ||= old.fire;
      next.swap ||= old.swap;
      next.spin ||= old.spin;
      next.melee ||= old.melee;
    }
  }

  /** Entrada para el paso actual. */
  take(): Input {
    const next = this.queue.shift();
    if (next) {
      this.last = next.input;
      this.applied = next.s;
      this.starve = 0;
      return next.input;
    }
    this.starve++;
    const coast = this.starve <= COAST_TICKS;
    return { ...IDLE_INPUT, moveX: coast ? this.last.moveX : 0, moveY: coast ? this.last.moveY : 0, aim: this.last.aim };
  }
}

/** Nombre limpio y sin repetir dentro de la sala. */
function uniqueName(raw: string, slot: number, taken: string[]): string {
  const base = raw.trim() ? displayName(raw, slot) : `Player #${slot + 1}`;
  if (!taken.includes(base)) return base;
  for (let n = 2; ; n++) {
    const suffix = ` ${n}`;
    const name = [...base].slice(0, 14 - suffix.length).join('') + suffix;
    if (!taken.includes(name)) return name;
  }
}

export class Room {
  readonly seats: (Member | null)[] = Array.from({ length: SEATS }, () => null);
  host = 0;
  state: GameState | null = null;
  private brains = new Map<number, NpcBrain>();
  private events: [number, SimEvent][] = [];
  private seed = 0;
  /** Nombre de NPC de cada lugar, sorteado al crear la sala. */
  readonly npcNames = pickNpcNames(SEATS, randomInt);
  /** Momento en que la sala quedó sin personas conectadas, o null. */
  emptySince: number | null = null;

  constructor(
    readonly id: string,
    private map: GameMap,
    private lan: string[],
  ) {}

  get playing(): boolean {
    return this.state !== null;
  }

  members(): Member[] {
    return this.seats.filter((m): m is Member => m !== null);
  }

  private connected(): Member[] {
    return this.members().filter((m) => m.peer);
  }

  /** Agrega a una persona nueva. Devuelve su lugar o un error. */
  add(peer: Peer, name: string, now: number): Member | ErrorCode {
    if (this.playing) return 'started';
    const slot = this.seats.indexOf(null);
    if (slot < 0) return 'full';
    const taken = this.members().map((m) => m.name);
    const m = new Member(slot, uniqueName(name, slot, taken), randomBytes(16).toString('hex'), peer);
    this.seats[slot] = m;
    if (this.connected().length === 1) this.host = slot;
    this.welcome(m);
    this.touch(now);
    this.broadcastLobby();
    return m;
  }

  /** Vuelve a conectar a alguien con su token. */
  rejoin(peer: Peer, token: string, now: number): Member | null {
    const m = this.members().find((x) => x.token === token);
    if (!m) return null;
    const old = m.peer;
    m.peer = peer;
    old?.close();
    m.queue = [];
    m.received = 0;
    m.applied = 0;
    if (this.state) {
      this.state.npc[m.slot] = false;
      this.brains.delete(m.slot);
    }
    if (!this.seats[this.host]?.peer) this.host = m.slot;
    this.welcome(m);
    if (this.state) m.send({ t: 'start' });
    this.touch(now);
    this.broadcastLobby();
    return m;
  }

  private welcome(m: Member): void {
    m.send({ t: 'welcome', room: this.id, you: m.slot, token: m.token, lan: this.lan });
  }

  /** La persona cerró la conexión. En la sala de espera libera su lugar; en la partida la reemplaza un NPC. */
  drop(m: Member, peer: Peer, now: number): void {
    if (this.seats[m.slot] !== m || m.peer !== peer) return;
    m.peer = null;
    m.leftAt = now;
    if (this.state) {
      this.state.npc[m.slot] = true;
      this.brains.set(m.slot, new NpcBrain(m.slot, this.seed));
    } else {
      this.seats[m.slot] = null;
    }
    this.pickHost();
    this.touch(now);
    this.broadcastLobby();
  }

  private pickHost(): void {
    if (this.seats[this.host]?.peer) return;
    const next = this.connected()[0];
    if (next) this.host = next.slot;
  }

  private touch(now: number): void {
    this.emptySince = this.connected().length ? null : now;
  }

  expired(now: number): boolean {
    return this.emptySince !== null && now - this.emptySince >= EMPTY_ROOM_TTL;
  }

  onMessage(m: Member, msg: ClientMsg): void {
    if (msg.t === 'start') {
      if (m.slot === this.host && !this.playing) this.start();
    } else if (msg.t === 'in') {
      if (this.playing) m.push(msg.s, msg.i);
    }
  }

  start(): void {
    this.seed = randomInt(0x7fffffff);
    const npc = this.seats.map((m) => m === null);
    this.state = createGame(this.map, this.seed, { npc });
    this.brains = new Map(npc.flatMap((isNpc, i) => (isNpc ? [[i, new NpcBrain(i, this.seed)] as const] : [])));
    this.events = [];
    for (const m of this.members()) {
      m.queue = [];
      m.received = 0;
      m.applied = 0;
      m.last = IDLE_INPUT;
      m.starve = 0;
    }
    this.broadcast({ t: 'start' });
    this.broadcastLobby();
    this.sendSnap();
  }

  /** Un paso de 1/60 s. */
  tick(now: number): void {
    const state = this.state;
    if (!state) return;
    // Quien no volvió a tiempo pierde su lugar; el NPC se queda.
    for (const m of this.members()) {
      if (!m.peer && now - m.leftAt >= RECONNECT_GRACE) {
        this.seats[m.slot] = null;
        this.broadcastLobby();
      }
    }
    const inputs: Input[] = [];
    for (let i = 0; i < SEATS; i++) {
      const m = this.seats[i];
      const brain = this.brains.get(i);
      inputs[i] = m?.peer ? m.take() : brain ? brain.think(state, TICK) : IDLE_INPUT;
    }
    for (const e of step(state, inputs, TICK)) this.events.push([state.tick, e]);
    if (state.winner !== null) {
      this.sendSnap();
      this.finish();
    } else if (state.tick % SNAP_EVERY === 0) this.sendSnap();
  }

  /** Fin de partida: todos vuelven a la sala de espera. Los desconectados pierden su lugar. */
  private finish(): void {
    this.state = null;
    this.brains.clear();
    for (const m of this.members()) if (!m.peer) this.seats[m.slot] = null;
    this.broadcastLobby();
  }

  private sendSnap(): void {
    if (!this.state) return;
    const s = JSON.stringify(toWire(this.state));
    const e = JSON.stringify(this.events);
    this.events = [];
    for (const m of this.connected()) m.send(`{"t":"snap","ack":${m.applied},"s":${s},"e":${e}}`);
  }

  lobby(): LobbyMsg {
    return {
      t: 'lobby',
      seats: this.seats.map((m, i) =>
        m ? { name: m.name, human: true, connected: m.peer !== null } : { name: this.npcNames[i]!, human: false, connected: false },
      ),
      host: this.host,
      playing: this.playing,
    };
  }

  private broadcastLobby(): void {
    this.broadcast(this.lobby());
  }

  private broadcast(msg: ServerMsg): void {
    const data = JSON.stringify(msg);
    for (const m of this.connected()) m.send(data);
  }
}

/** Todas las salas del servidor. */
export class Rooms {
  readonly rooms = new Map<string, Room>();

  constructor(
    private map: GameMap,
    private lan: string[] = [],
  ) {}

  /** Recibe el saludo de una conexión nueva. Devuelve la sala y el lugar, o un error. */
  hello(peer: Peer, h: HelloMsg, now: number): { room: Room; member: Member } | ErrorCode {
    if (h.v !== PROTOCOL_VERSION) return 'version';
    let room = this.rooms.get(h.room);
    if (room && h.token) {
      const member = room.rejoin(peer, h.token, now);
      if (member) return { room, member };
    }
    if (h.create) {
      if (room) return 'exists';
      if (this.rooms.size >= MAX_ROOMS) return 'busy';
      room = new Room(h.room, this.map, this.lan);
      this.rooms.set(h.room, room);
    } else if (!room) return 'no-room';
    const member = room.add(peer, h.name, now);
    if (typeof member === 'string') return member;
    return { room, member };
  }

  tick(now: number): void {
    for (const [id, room] of this.rooms) {
      if (room.expired(now)) this.rooms.delete(id);
      else room.tick(now);
    }
  }
}
