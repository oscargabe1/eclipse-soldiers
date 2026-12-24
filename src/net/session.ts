/**
 * Conexión del navegador con el servidor de salas: entrar, reconectar y mandar `Input`.
 * No dibuja ni toca la simulación; avisa con callbacks.
 */
import {
  PROTOCOL_VERSION,
  RECONNECT_GRACE,
  WS_PATH,
  encodeInput,
  type ClientMsg,
  type ErrorCode,
  type LobbyMsg,
  type Seat,
  type ServerMsg,
  type SnapMsg,
} from './protocol';
import type { Input } from '../sim/types';

const CONNECT_TIMEOUT = 2500;
const RETRY_EVERY = 2000;

/** Dirección del servidor: la de `VITE_SERVER_URL` o el mismo sitio que entregó el juego. */
export function serverUrl(): string {
  const env = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (env) return env;
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${WS_PATH}`;
}

const tokenKey = (room: string) => `eclipse-soldiers:token:${room}`;
function readToken(room: string): string | undefined {
  try {
    return sessionStorage.getItem(tokenKey(room)) ?? undefined;
  } catch {
    return undefined;
  }
}
function writeToken(room: string, token: string): void {
  try {
    sessionStorage.setItem(tokenKey(room), token);
  } catch {
    /* sin almacenamiento: recargar la página no reconecta */
  }
}

export type EnterResult = 'ok' | 'offline' | ErrorCode;

export interface SessionEvents {
  lobby(msg: LobbyMsg): void;
  start(): void;
  snap(msg: SnapMsg): void;
  /** La conexión se cortó y se está intentando volver (true) o ya volvió (false). */
  reconnecting(on: boolean): void;
  /** No se pudo volver a la sala. */
  lost(reason: ErrorCode | 'offline'): void;
}

export class Session {
  room: string | null = null;
  you = -1;
  host = 0;
  seats: Seat[] = [];
  playing = false;
  lan: string[] = [];
  private ws: WebSocket | null = null;
  private seq = 0;
  private name = '';
  private lostAt = 0;
  private retry: ReturnType<typeof setTimeout> | null = null;

  constructor(private on: SessionEvents) {}

  get active(): boolean {
    return this.room !== null;
  }

  get isHost(): boolean {
    return this.you === this.host;
  }

  /** Crea o se une a una sala. Espera la bienvenida o un error. */
  async enter(room: string, name: string, create: boolean): Promise<EnterResult> {
    this.leave();
    this.name = name;
    const r = await this.open(room, create);
    if (r === 'ok') this.room = room;
    return r;
  }

  private open(room: string, create: boolean): Promise<EnterResult> {
    return new Promise((done) => {
      let settled = false;
      const finish = (r: EnterResult) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (r !== 'ok') ws.close();
        done(r);
      };
      let ws: WebSocket;
      try {
        ws = new WebSocket(serverUrl());
      } catch {
        done('offline');
        return;
      }
      const timer = setTimeout(() => finish('offline'), CONNECT_TIMEOUT);
      ws.onopen = () => {
        const token = readToken(room);
        this.raw(ws, { t: 'hello', v: PROTOCOL_VERSION, room, name: this.name, create, ...(token ? { token } : {}) });
      };
      ws.onerror = () => finish('offline');
      ws.onclose = () => {
        finish('offline');
        if (this.ws === ws) this.closed();
      };
      ws.onmessage = (ev) => {
        let msg: ServerMsg;
        try {
          msg = JSON.parse(String(ev.data)) as ServerMsg;
        } catch {
          return;
        }
        if (msg.t === 'error') return finish(msg.code);
        if (msg.t === 'welcome') {
          this.ws = ws;
          this.you = msg.you;
          this.lan = msg.lan;
          this.seq = 0;
          writeToken(msg.room, msg.token);
          finish('ok');
          return;
        }
        if (this.ws !== ws) return;
        if (msg.t === 'lobby') {
          this.seats = msg.seats;
          this.host = msg.host;
          this.playing = msg.playing;
          this.on.lobby(msg);
        } else if (msg.t === 'start') {
          this.seq = 0;
          this.on.start();
        } else if (msg.t === 'snap') this.on.snap(msg);
      };
    });
  }

  /** Se cortó la conexión sin que la persona saliera: reintenta con el token. */
  private closed(): void {
    this.ws = null;
    if (!this.room) return;
    this.lostAt = performance.now();
    this.on.reconnecting(true);
    this.scheduleRetry();
  }

  private scheduleRetry(): void {
    this.retry = setTimeout(async () => {
      this.retry = null;
      const room = this.room;
      if (!room) return;
      const r = await this.open(room, false);
      if (this.room !== room) return;
      if (r === 'ok') this.on.reconnecting(false);
      else if (r === 'offline' && performance.now() - this.lostAt < RECONNECT_GRACE * 1000) this.scheduleRetry();
      else {
        this.room = null;
        this.on.lost(r);
      }
    }, RETRY_EVERY);
  }

  private raw(ws: WebSocket, msg: ClientMsg): void {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }

  private send(msg: ClientMsg): void {
    if (this.ws) this.raw(this.ws, msg);
  }

  start(): void {
    this.send({ t: 'start' });
  }

  /** Manda un `Input` y devuelve su número. */
  input(i: Input): number {
    this.seq++;
    this.send({ t: 'in', s: this.seq, i: encodeInput(i) });
    return this.seq;
  }

  leave(): void {
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    this.room = null;
    this.playing = false;
    this.seats = [];
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }
}
