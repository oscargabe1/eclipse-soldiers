import { describe, expect, it } from 'vitest';
import arcosJson from '../public/assets/mapa-arcos.json';
import { Rooms } from './room';
import { newSessionId } from '../src/session/id';
import { TICK } from '../src/sim/config';
import { buildMap, type MapJson } from '../src/sim/map';
import { IDLE_INPUT, type Input } from '../src/sim/types';
import { NetMatch } from '../src/net/net-match';
import {
  PROTOCOL_VERSION,
  ROOM_ID,
  decodeInput,
  encodeInput,
  parseClientMsg,
  type InputMsg,
  type ServerMsg,
  type SnapMsg,
} from '../src/net/protocol';

const map = buildMap(arcosJson as MapJson);

describe('protocolo', () => {
  it('el id de sesión tiene la forma que acepta el servidor', () => {
    for (let i = 0; i < 50; i++) expect(newSessionId()).toMatch(ROOM_ID);
  });

  it('Input ida y vuelta, con el movimiento limitado a -1..1', () => {
    const i: Input = { moveX: 1, moveY: -1, aim: 2.5, fire: true, swap: false, spin: true, melee: true };
    expect(decodeInput(encodeInput(i))).toEqual(i);
    expect(decodeInput([5, -9, 0, 0])).toMatchObject({ moveX: 1, moveY: -1 });
  });

  it('rechaza mensajes inválidos o grandes', () => {
    const room = newSessionId();
    const ok = { t: 'hello', v: PROTOCOL_VERSION, room, name: 'Ana', create: true };
    expect(parseClientMsg(JSON.stringify(ok))).toMatchObject({ t: 'hello', room });
    expect(parseClientMsg(JSON.stringify({ ...ok, room: 'nope' }))).toBeNull();
    expect(parseClientMsg(JSON.stringify({ ...ok, token: 'x' }))).toBeNull();
    expect(parseClientMsg(JSON.stringify({ ...ok, name: 'x'.repeat(50) }))).toMatchObject({ name: 'x'.repeat(14) });
    expect(parseClientMsg(JSON.stringify({ t: 'in', s: 1, i: [0, 0, 0, 99] }))).toBeNull();
    expect(parseClientMsg(JSON.stringify({ t: 'in', s: 0, i: [0, 0, 0, 0] }))).toBeNull();
    expect(parseClientMsg(JSON.stringify({ t: 'in', s: 1, i: [0, 0, null, 0] }))).toBeNull();
    expect(parseClientMsg('{"t":"in"')).toBeNull();
    expect(parseClientMsg(JSON.stringify({ t: 'other' }))).toBeNull();
    expect(parseClientMsg(' '.repeat(600))).toBeNull();
  });
});

/** Un servidor y un navegador en el mismo proceso, con retraso en cada sentido. */
function harness(lagTicks: number) {
  const rooms = new Rooms(map);
  const id = newSessionId();
  let tick = 0;
  const toServer: { at: number; msg: InputMsg }[] = [];
  const toClient: { at: number; msg: ServerMsg }[] = [];
  const peer = { send: (d: string) => toClient.push({ at: tick + lagTicks, msg: JSON.parse(d) as ServerMsg }), close() {} };
  const r = rooms.hello(peer, { t: 'hello', v: PROTOCOL_VERSION, room: id, name: 'A', create: true }, 0);
  if (typeof r === 'string') throw new Error(r);
  r.room.start();
  let seq = 0;
  let match: NetMatch | null = null;
  const send = (i: Input) => {
    seq++;
    toServer.push({ at: tick + lagTicks, msg: { t: 'in', s: seq, i: encodeInput(i) } });
    return seq;
  };
  /** Avanza un paso de servidor y uno de navegador. */
  const run = (input: Input) => {
    tick++;
    while (toServer[0] && toServer[0].at <= tick) r.room.onMessage(r.member, toServer.shift()!.msg);
    r.room.tick(tick * TICK);
    while (toClient[0] && toClient[0].at <= tick) {
      const msg = toClient.shift()!.msg;
      if (msg.t !== 'snap') continue;
      if (!match) match = new NetMatch(map, 0, msg as SnapMsg, send, tick * TICK);
      else match.onSnap(msg as SnapMsg, tick * TICK);
    }
    match?.advance(TICK, () => input, tick * TICK);
  };
  return { room: r.room, run, get match() { return match; } };
}

describe('partida en línea', () => {
  it('el soldado propio se mueve en cuanto se pulsa, antes de que el servidor responda', () => {
    const h = harness(6);
    for (let i = 0; i < 20; i++) h.run(IDLE_INPUT);
    const m = h.match!;
    const before = m.state.soldiers[0]!.x;
    const serverBefore = h.room.state!.soldiers[0]!.x;
    h.run({ ...IDLE_INPUT, moveX: 1 });
    h.run({ ...IDLE_INPUT, moveX: 1 });
    expect(m.state.soldiers[0]!.x).toBeGreaterThan(before);
    // El servidor todavía no recibió nada.
    expect(h.room.state!.soldiers[0]!.x).toBe(serverBefore);
  });

  it('predicción y servidor terminan en el mismo lugar', () => {
    const h = harness(6);
    for (let i = 0; i < 20; i++) h.run(IDLE_INPUT);
    for (let i = 0; i < 40; i++) h.run({ ...IDLE_INPUT, moveX: i < 20 ? 1 : 0, moveY: i < 30 ? 1 : 0 });
    for (let i = 0; i < 30; i++) h.run(IDLE_INPUT);
    const mine = h.match!.state.soldiers[0]!;
    const official = h.room.state!.soldiers[0]!;
    expect(Math.hypot(mine.x - official.x, mine.y - official.y)).toBeLessThan(0.5);
  });

  it('los demás se dibujan atrás del último estado, sin pasarlo', () => {
    const h = harness(3);
    for (let i = 0; i < 120; i++) h.run(IDLE_INPUT);
    const shown = h.match!.state.time;
    expect(shown).toBeLessThan(h.room.state!.time);
    expect(shown).toBeGreaterThan(h.room.state!.time - 0.5);
  });
});
