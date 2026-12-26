import { describe, expect, it } from 'vitest';
import arcosJson from '../public/assets/mapa-arcos.json';
import { EMPTY_ROOM_TTL, PROTOCOL_VERSION, RECONNECT_GRACE, type HelloMsg, type ServerMsg } from '../src/net/protocol';
import { GOAL, NPC_NAMES } from '../src/sim/config';
import { buildMap, type MapJson } from '../src/sim/map';
import { Rooms, type Member, type Room } from './room';

const map = buildMap(arcosJson as MapJson);
const ROOM = 'AB12';

class FakePeer {
  got: ServerMsg[] = [];
  closed = false;
  send(data: string) {
    this.got.push(JSON.parse(data) as ServerMsg);
  }
  close() {
    this.closed = true;
  }
  last<T extends ServerMsg['t']>(t: T): Extract<ServerMsg, { t: T }> | undefined {
    return this.got.filter((m) => m.t === t).pop() as Extract<ServerMsg, { t: T }> | undefined;
  }
}

const hello = (create: boolean, name = '', extra: Partial<HelloMsg> = {}): HelloMsg => ({
  t: 'hello',
  v: PROTOCOL_VERSION,
  room: ROOM,
  name,
  create,
  ...extra,
});

function setup(guests = 1) {
  const rooms = new Rooms(map, ['192.168.1.20']);
  const hostPeer = new FakePeer();
  const r = rooms.hello(hostPeer, hello(true, 'Oscar'), 0);
  if (typeof r === 'string') throw new Error(r);
  const peers = [hostPeer];
  const members: Member[] = [r.member];
  for (let g = 0; g < guests; g++) {
    const p = new FakePeer();
    const j = rooms.hello(p, hello(false, `Invitado${g}`), 0);
    if (typeof j === 'string') throw new Error(j);
    peers.push(p);
    members.push(j.member);
  }
  return { rooms, room: r.room as Room, peers, members };
}

describe('salas', () => {
  it('crear da el lugar 0 y unirse el siguiente; todos ven la sala', () => {
    const { peers, members } = setup(1);
    expect(members.map((m) => m.slot)).toEqual([0, 1]);
    const welcome = peers[0]!.last('welcome')!;
    expect(welcome.you).toBe(0);
    expect(welcome.lan).toEqual(['192.168.1.20']);
    expect(welcome.token).toMatch(/^[0-9a-f]{32}$/);
    const lobby = peers[0]!.last('lobby')!;
    expect(lobby.seats.slice(0, 2).map((s) => s.name)).toEqual(['Oscar', 'Invitado0']);
    const npc = lobby.seats.slice(2).map((s) => s.name);
    for (const n of npc) expect(NPC_NAMES).toContain(n);
    expect(new Set(npc).size).toBe(2);
    expect(lobby.seats.map((s) => s.human)).toEqual([true, true, false, false]);
    expect(lobby.host).toBe(0);
  });

  it('errores claros: no existe, ya existe, llena, versión, partida empezada', () => {
    const rooms = new Rooms(map);
    expect(rooms.hello(new FakePeer(), hello(false), 0)).toBe('no-room');
    expect(rooms.hello(new FakePeer(), hello(true, '', { v: 999 }), 0)).toBe('version');
    rooms.hello(new FakePeer(), hello(true), 0);
    expect(rooms.hello(new FakePeer(), hello(true), 0)).toBe('exists');
    for (let i = 0; i < 3; i++) expect(typeof rooms.hello(new FakePeer(), hello(false), 0)).toBe('object');
    expect(rooms.hello(new FakePeer(), hello(false), 0)).toBe('full');
    const { rooms: r2, room } = setup(0);
    room.start();
    expect(r2.hello(new FakePeer(), hello(false), 0)).toBe('started');
  });

  it('nombres repetidos llevan un número y los vacíos son Player #n', () => {
    const rooms = new Rooms(map);
    const a = rooms.hello(new FakePeer(), hello(true, 'Ana'), 0);
    const b = rooms.hello(new FakePeer(), hello(false, 'Ana'), 0);
    const c = rooms.hello(new FakePeer(), hello(false, ''), 0);
    expect([a, b, c].map((r) => (typeof r === 'string' ? r : r.member.name))).toEqual(['Ana', 'Ana 2', 'Player #3']);
  });

  it('solo el anfitrión inicia; los lugares vacíos son NPC y llegan estados', () => {
    const { room, peers, members } = setup(1);
    room.onMessage(members[1]!, { t: 'start' });
    expect(room.playing).toBe(false);
    room.onMessage(members[0]!, { t: 'start' });
    expect(room.playing).toBe(true);
    expect(room.state!.npc).toEqual([false, false, true, true]);
    for (let i = 0; i < 10; i++) room.tick(i / 60);
    const snaps = peers[1]!.got.filter((m) => m.t === 'snap');
    expect(snaps.length).toBeGreaterThanOrEqual(5);
    expect(peers[1]!.last('start')).toBeDefined();
  });

  it('aplica los Input en orden, confirma el último y descarta repetidos', () => {
    const { room, peers, members } = setup(0);
    room.start();
    const s = room.state!.soldiers[0]!;
    const x0 = s.x;
    for (let seq = 1; seq <= 20; seq++) room.onMessage(members[0]!, { t: 'in', s: seq, i: [1, 0, 0, 0] });
    room.onMessage(members[0]!, { t: 'in', s: 3, i: [-1, 0, 0, 0] });
    for (let i = 0; i < 8; i++) room.tick(i / 60);
    expect(s.x).toBeGreaterThan(x0);
    // Se guardan como máximo 8: el resto se descartó y la confirmación salta.
    expect(peers[0]!.last('snap')!.ack).toBe(20);
  });

  it('sin Input, repite el movimiento unos pasos y luego se queda quieto', () => {
    const { room, members } = setup(0);
    room.start();
    room.onMessage(members[0]!, { t: 'in', s: 1, i: [1, 0, 0, 1] });
    room.tick(0);
    const fired = room.state!.bullets.length;
    for (let i = 0; i < 20; i++) room.tick(i / 60);
    const x = room.state!.soldiers[0]!.x;
    room.tick(1);
    expect(room.state!.soldiers[0]!.x).toBe(x);
    // El disparo no se repite.
    expect(room.state!.bullets.filter((b) => b.owner === 0).length).toBeLessThanOrEqual(fired);
  });

  it('desconexión a media partida: lo reemplaza un NPC y recupera su soldado con el token', () => {
    const { rooms, room, peers, members } = setup(1);
    room.start();
    const token = peers[1]!.last('welcome')!.token;
    room.drop(members[1]!, peers[1]!, 1);
    expect(room.state!.npc[1]).toBe(true);
    expect(peers[0]!.last('lobby')!.seats[1]).toMatchObject({ human: true, connected: false });
    const back = new FakePeer();
    const r = rooms.hello(back, hello(false, 'x', { token }), 2);
    expect(typeof r).toBe('object');
    expect(back.last('welcome')!.you).toBe(1);
    expect(back.last('start')).toBeDefined();
    expect(room.state!.npc[1]).toBe(false);
  });

  it('si no vuelve a tiempo pierde su lugar', () => {
    const { room, peers, members } = setup(1);
    room.start();
    room.drop(members[1]!, peers[1]!, 0);
    room.tick(RECONNECT_GRACE + 1);
    expect(room.seats[1]).toBeNull();
    expect(room.state!.npc[1]).toBe(true);
  });

  it('una conexión vieja que se cierra tarde no saca a quien ya se reconectó', () => {
    const { rooms, room, peers, members } = setup(1);
    room.start();
    const token = peers[1]!.last('welcome')!.token;
    const back = new FakePeer();
    rooms.hello(back, hello(false, '', { token }), 1);
    expect(peers[1]!.closed).toBe(true);
    room.drop(members[1]!, peers[1]!, 2);
    expect(room.state!.npc[1]).toBe(false);
  });

  it('si el anfitrión se va, la siguiente persona es anfitriona', () => {
    const { room, peers, members } = setup(2);
    room.drop(members[0]!, peers[0]!, 0);
    expect(room.host).toBe(1);
    expect(peers[2]!.last('lobby')!.host).toBe(1);
    expect(room.seats[0]).toBeNull();
  });

  it('una sala sin personas se borra después de un minuto', () => {
    const { rooms, room, peers, members } = setup(0);
    room.drop(members[0]!, peers[0]!, 10);
    rooms.tick(10 + EMPTY_ROOM_TTL - 1);
    expect(rooms.rooms.has(ROOM)).toBe(true);
    rooms.tick(10 + EMPTY_ROOM_TTL);
    expect(rooms.rooms.has(ROOM)).toBe(false);
  });

  it('al ganar, se manda el estado final y todos vuelven a la sala de espera', () => {
    const { room, peers } = setup(1);
    room.start();
    const st = room.state!;
    const me = st.soldiers[0]!;
    me.x = st.map.hillX;
    me.y = st.map.hillY;
    me.hill = GOAL - 0.001;
    for (const o of st.soldiers.slice(1)) {
      o.alive = false;
      o.deadT = 0;
    }
    room.tick(0);
    const final = peers[1]!.last('snap')!;
    expect(final.s.winner).toBe(0);
    expect(final.e.some(([, e]) => e.type === 'victory')).toBe(true);
    expect(room.playing).toBe(false);
    expect(peers[1]!.last('lobby')!.playing).toBe(false);
  });
});
