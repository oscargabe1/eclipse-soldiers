/**
 * Mensajes entre el navegador y el servidor de salas. Lo usan los dos lados.
 * Sin DOM ni Node: solo tipos, validación y copias del estado.
 */
import type { GameMap, GameState, Input, SimEvent } from '../sim/types';

/** Sube este número cuando cambie un mensaje o una regla de `src/sim/`. */
export const PROTOCOL_VERSION = 1;

/** Ruta del WebSocket en el servidor. */
export const WS_PATH = '/ws';

/** Tamaño máximo de un mensaje del navegador, en bytes. */
export const MAX_CLIENT_MESSAGE = 512;

/** El servidor manda el estado cada tantos pasos (60 / 2 = 30 por segundo). */
export const SNAP_EVERY = 2;

/** Segundos que se guarda el lugar de alguien que se desconectó a media partida. */
export const RECONNECT_GRACE = 60;

/** Segundos que vive una sala sin personas. */
export const EMPTY_ROOM_TTL = 60;

export const MAX_NAME = 14;

// --- Navegador a servidor ---

export interface HelloMsg {
  t: 'hello';
  v: number;
  room: string;
  name: string;
  /** true = crear la sala; false = unirse a una que ya existe. */
  create: boolean;
  /** Token de reconexión de una visita anterior a esta sala. */
  token?: string;
}
export interface StartMsg {
  t: 'start';
}
/** Un `Input` comprimido: [moveX, moveY, aim, acciones]. Acciones: 1 disparo, 2 cambio, 4 giro, 8 golpe. */
export type WireInput = [number, number, number, number];
export interface InputMsg {
  t: 'in';
  /** Número de secuencia, crece de 1 en 1. */
  s: number;
  i: WireInput;
}
export type ClientMsg = HelloMsg | StartMsg | InputMsg;

// --- Servidor a navegador ---

export type ErrorCode = 'no-room' | 'full' | 'started' | 'exists' | 'version' | 'bad' | 'busy';

export interface Seat {
  name: string;
  /** Lo controla una persona (aunque esté desconectada esperando volver). */
  human: boolean;
  connected: boolean;
}
export interface WelcomeMsg {
  t: 'welcome';
  room: string;
  you: number;
  token: string;
  /** Direcciones IPv4 del servidor en la red local, para armar el enlace de invitación. */
  lan: string[];
}
export interface ErrorMsg {
  t: 'error';
  code: ErrorCode;
}
export interface LobbyMsg {
  t: 'lobby';
  seats: Seat[];
  host: number;
  playing: boolean;
}
export interface StartedMsg {
  t: 'start';
}
/** Estado oficial sin el mapa. */
export type WireState = Omit<GameState, 'map'>;
export interface SnapMsg {
  t: 'snap';
  /** Último `Input` de este jugador ya aplicado (0 = ninguno). */
  ack: number;
  s: WireState;
  /** Eventos de los pasos desde el estado anterior: [paso, evento]. */
  e: [number, SimEvent][];
}
export type ServerMsg = WelcomeMsg | ErrorMsg | LobbyMsg | StartedMsg | SnapMsg;

// --- Input ---

const FIRE = 1;
const SWAP = 2;
const SPIN = 4;
const MELEE = 8;

export function encodeInput(i: Input): WireInput {
  const a = (i.fire ? FIRE : 0) | (i.swap ? SWAP : 0) | (i.spin ? SPIN : 0) | (i.melee ? MELEE : 0);
  return [i.moveX, i.moveY, i.aim, a];
}

const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

export function decodeInput(w: WireInput): Input {
  const [mx, my, aim, a] = w;
  return {
    moveX: clamp1(mx),
    moveY: clamp1(my),
    aim,
    fire: (a & FIRE) !== 0,
    swap: (a & SWAP) !== 0,
    spin: (a & SPIN) !== 0,
    melee: (a & MELEE) !== 0,
  };
}

// --- Validación de lo que manda el navegador ---

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Id de sala: los mismos símbolos y forma que `newSessionId`. */
export const ROOM_ID = /^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){5}$/;

/** Lee un mensaje del navegador. Devuelve null si no es válido. */
export function parseClientMsg(raw: string): ClientMsg | null {
  if (raw.length > MAX_CLIENT_MESSAGE) return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(m)) return null;
  switch (m.t) {
    case 'hello': {
      const { v, room, name, create, token } = m;
      if (!isNum(v) || typeof room !== 'string' || !ROOM_ID.test(room)) return null;
      if (typeof name !== 'string' || typeof create !== 'boolean') return null;
      if (token !== undefined && (typeof token !== 'string' || !/^[0-9a-f]{32}$/.test(token))) return null;
      return { t: 'hello', v, room, name: [...name].slice(0, MAX_NAME).join(''), create, token };
    }
    case 'start':
      return { t: 'start' };
    case 'in': {
      const { s, i } = m;
      if (!isNum(s) || !Number.isInteger(s) || s < 1) return null;
      if (!Array.isArray(i) || i.length !== 4 || !i.every(isNum)) return null;
      const [mx, my, aim, a] = i as number[];
      if (Math.abs(aim!) > 100 || !Number.isInteger(a) || a! < 0 || a! > 15) return null;
      return { t: 'in', s, i: [mx!, my!, aim!, a!] };
    }
    default:
      return null;
  }
}

// --- Estado ---

/** Estado oficial para mandar: todo menos el mapa, que cada lado ya tiene. */
export function toWire(state: GameState): WireState {
  const { map: _map, ...rest } = state;
  return rest;
}

export function fromWire(w: WireState, map: GameMap): GameState {
  return { ...w, map };
}

/** Copia profunda del estado. El mapa no cambia, así que se comparte. */
export function cloneState(state: GameState): GameState {
  return fromWire(structuredClone(toWire(state)), state.map);
}
