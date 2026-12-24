import arcosJson from '../public/assets/mapa-arcos.json';
import { Music } from './audio/music';
import { Sfx } from './audio/sfx';
import { Controls } from './input/controls';
import { Match } from './match';
import { NetMatch } from './net/net-match';
import { ROOM_ID, type ErrorCode, type SnapMsg } from './net/protocol';
import { Session, type EnterResult } from './net/session';
import { imageUrl, loadAssets } from './render/assets';
import { Renderer, WIN_TABLE_AT } from './render/renderer';
import { byHill } from './render/scoreboard';
import { newSessionId } from './session/id';
import { AMBIENCE, AMBIENCES, GOAL, PLAYER_SLOTS } from './sim/config';
import { buildMap, type MapJson } from './sim/map';
import { IDLE_INPUT } from './sim/types';
import { displayName } from './ui/names';
import { prefs } from './ui/prefs';
import { copyText, el, showScreen } from './ui/screens';

type Phase = 'menu' | 'lobby' | 'play' | 'pause' | 'win';

/** Si un cuadro tarda mucho (pestaña oculta), no se intenta alcanzar todo el tiempo perdido. */
const MAX_FRAME = 0.25;

const NET_ERRORS: Record<ErrorCode | 'offline', string> = {
  'no-room': 'No existe una sala con ese id.',
  full: 'La sala está llena.',
  started: 'Esa partida ya empezó. Espera a que termine e inténtalo otra vez.',
  exists: 'Ese id ya está en uso. Genera otro.',
  version: 'Tu versión del juego es distinta a la del servidor. Recarga la página.',
  bad: 'El servidor rechazó la conexión.',
  busy: 'El servidor está lleno. Intenta más tarde.',
  offline: 'No se encontró el servidor de partidas.',
};

/** Acepta el id con o sin guiones, en minúsculas o con espacios. */
function normalizeRoomId(raw: string): string | null {
  const c = raw.toUpperCase().replace(/[^0-9A-Z]/g, '');
  const id = c.match(/.{1,4}/g)?.join('-') ?? '';
  return ROOM_ID.test(id) ? id : null;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

async function main(): Promise<void> {
  const canvas = el<HTMLCanvasElement>('game');
  const stage = el('stage');
  const assets = await loadAssets();
  const renderer = new Renderer(canvas, assets);
  const controls = new Controls(canvas, () => renderer.view);
  const map = buildMap(arcosJson as MapJson);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  renderer.reducedMotion = still.matches;
  still.addEventListener('change', () => (renderer.reducedMotion = still.matches));
  const sfx = new Sfx(`${import.meta.env.BASE_URL}assets/sonidos/`);
  const music = new Music();
  // El navegador solo permite audio después del primer clic o tecla.
  for (const type of ['pointerdown', 'keydown'] as const)
    window.addEventListener(
      type,
      () => {
        sfx.unlock();
        music.start();
      },
      { capture: true },
    );

  let phase: Phase = 'menu';
  let match: Match | NetMatch | null = null;
  /** El servidor anunció el inicio y falta el primer estado. */
  let awaitingStart = false;
  let names: string[] = [];
  let board = false;
  let snap = false;
  let winT = 0;

  const fit = () => renderer.resize(stage.clientWidth, stage.clientHeight);
  new ResizeObserver(fit).observe(stage);
  fit();

  // --- Inicio ---
  const nameInput = el<HTMLInputElement>('name');
  nameInput.value = prefs.name;
  nameInput.addEventListener('input', () => (prefs.name = nameInput.value));
  const sid = el('sid');
  sid.textContent = newSessionId();
  el('newid').addEventListener('click', () => (sid.textContent = newSessionId()));
  el('copy').addEventListener('click', (e) => copyText(e.currentTarget as HTMLButtonElement, sid));
  el('copy2').addEventListener('click', (e) => copyText(e.currentTarget as HTMLButtonElement, el('sid2')));
  el('play').addEventListener('click', () => void hostRoom());

  // --- En línea ---
  const netMsg = el('net-msg');
  const netStatus = el('net-status');
  const joinBox = el('join');
  const joinId = el<HTMLInputElement>('join-id');
  const showNetMsg = (text: string) => {
    netMsg.textContent = text;
    netMsg.hidden = !text;
  };
  const session = new Session({
    lobby: () => {
      if (match instanceof NetMatch) names = session.seats.map((x) => x.name);
      if (phase === 'lobby') fillLobby();
    },
    start: () => {
      awaitingStart = true;
    },
    snap: (msg: SnapMsg) => {
      const now = performance.now() / 1000;
      if (awaitingStart || !(match instanceof NetMatch)) {
        awaitingStart = false;
        beginNetMatch(msg, now);
      } else match.onSnap(msg, now);
    },
    reconnecting: (on) => {
      netStatus.textContent = 'Se perdió la conexión. Reconectando…';
      netStatus.hidden = !on;
    },
    lost: (reason) => {
      netStatus.hidden = true;
      setHash(null);
      go('menu');
      showNetMsg(`Se perdió la conexión con la sala. ${NET_ERRORS[reason]}`);
    },
  });
  const busy = (on: boolean) => {
    for (const id of ['play', 'join-open', 'join-go']) el<HTMLButtonElement>(id).disabled = on;
  };
  const setHash = (room: string | null) => history.replaceState(null, '', room ? `#${room}` : location.pathname + location.search);

  async function hostRoom(): Promise<void> {
    showNetMsg('');
    busy(true);
    let r: EnterResult = await session.enter(sid.textContent ?? '', prefs.name, true);
    if (r === 'exists') {
      sid.textContent = newSessionId();
      r = await session.enter(sid.textContent, prefs.name, true);
    }
    busy(false);
    if (r === 'ok') setHash(session.room);
    else if (r !== 'offline') return showNetMsg(NET_ERRORS[r]);
    // Sin servidor: partida local contra 3 NPC.
    go('lobby');
  }

  async function joinRoom(raw: string): Promise<void> {
    const id = normalizeRoomId(raw);
    if (!id) return showNetMsg('Ese id no es válido: son 24 letras y números en grupos de 4.');
    showNetMsg('');
    busy(true);
    const r = await session.enter(id, prefs.name, false);
    busy(false);
    if (r !== 'ok') return showNetMsg(NET_ERRORS[r]);
    sid.textContent = id;
    setHash(id);
    if (!awaitingStart && !(match instanceof NetMatch && !match.over)) go('lobby');
  }

  el('join-open').addEventListener('click', () => {
    joinBox.hidden = false;
    joinId.focus();
  });
  el('join-go').addEventListener('click', () => void joinRoom(joinId.value));
  joinId.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') void joinRoom(joinId.value);
  });

  function leaveRoom(): void {
    session.leave();
    awaitingStart = false;
    netStatus.hidden = true;
    setHash(null);
  }

  /** Enlace para invitar. Si el juego se abrió en localhost, usa la dirección de la red local. */
  function inviteLink(): string {
    const u = new URL(location.href);
    u.hash = session.room ?? '';
    const ip = session.lan[0];
    if (LOCAL_HOSTS.has(u.hostname) && ip) u.hostname = ip;
    return u.toString();
  }

  function beginNetMatch(msg: SnapMsg, now: number): void {
    names = session.seats.map((x) => x.name);
    match = new NetMatch(map, session.you, msg, (i) => session.input(i), now);
    renderer.effects.clear();
    snap = true;
    winT = 0;
    go('play');
  }

  // --- Sala de espera ---
  el<HTMLImageElement>('lobby-map').src = imageUrl(AMBIENCES[AMBIENCE].image);
  el('begin').addEventListener('click', () => (session.active ? session.start() : startMatch()));
  el('back').addEventListener('click', () => {
    leaveRoom();
    go('menu');
  });
  el('copy-link').addEventListener('click', (e) => copyText(e.currentTarget as HTMLButtonElement, el('link')));

  function seatLabel(i: number): [string, string, boolean] {
    if (!session.active) return [displayName(i === 0 ? prefs.name : '', i), i === 0 ? 'Tú, listo' : 'NPC', i === 0];
    const seat = session.seats[i];
    const host = i === session.host ? ' (anfitrión)' : '';
    if (!seat) return [PLAYER_SLOTS[i]?.name ?? '', 'NPC', false];
    if (i === session.you) return [seat.name, `Tú, listo${host}`, true];
    if (!seat.human) return [seat.name, 'NPC', false];
    return [seat.name, (seat.connected ? 'Conectado' : 'Reconectando…') + host, seat.connected];
  }

  function fillLobby(): void {
    el('sid2').textContent = session.room ?? sid.textContent;
    el('invite').hidden = !session.active;
    if (session.active) el('link').textContent = inviteLink();
    const begin = el<HTMLButtonElement>('begin');
    const canStart = !session.active || session.isHost;
    begin.disabled = !canStart;
    begin.textContent = canStart ? 'Iniciar partida' : 'Esperando al anfitrión';
    const rows = PLAYER_SLOTS.map((slot, i) => {
      const d = document.createElement('div');
      d.className = 'seat';
      d.style.setProperty('--c', slot.color);
      const c = document.createElement('canvas');
      renderer.portrait(c, i);
      const n = document.createElement('b');
      const [name, status, ok] = seatLabel(i);
      n.textContent = name;
      const t = document.createElement('span');
      t.textContent = status;
      if (ok) t.className = 'ok';
      d.append(c, n, t);
      return d;
    });
    el('seats').replaceChildren(...rows);
  }

  // --- Pausa ---
  el('cont').addEventListener('click', () => go('play'));
  el('quit').addEventListener('click', () => {
    leaveRoom();
    go('menu');
  });
  el('pause-btn').addEventListener('click', () => go('pause'));
  for (const [id, key] of [
    ['vol-music', 'music'],
    ['vol-fx', 'effects'],
  ] as const) {
    const input = el<HTMLInputElement>(id);
    const out = el<HTMLOutputElement>(`${id}-out`);
    const show = () => (out.textContent = `${input.value}%`);
    const target = key === 'music' ? music : sfx;
    input.value = String(Math.round(prefs[key] * 100));
    target.setVolume(prefs[key]);
    show();
    input.addEventListener('input', () => {
      prefs[key] = Number(input.value) / 100;
      target.setVolume(prefs[key]);
      show();
    });
  }

  // --- Sonido: M activa o quita todo el audio, efectos y música ---
  const soundBtn = el<HTMLButtonElement>('sound-btn');
  const setSound = (on: boolean) => {
    prefs.sound = on;
    sfx.setEnabled(on);
    music.setEnabled(on);
    soundBtn.textContent = `Sonido: ${on ? 'sí' : 'no'} (M)`;
  };
  setSound(prefs.sound);
  soundBtn.addEventListener('click', () => {
    setSound(!prefs.sound);
    canvas.focus({ preventScroll: true });
  });

  // --- Fin de partida ---
  el('again').addEventListener('click', () => (session.active ? go('lobby') : startMatch()));
  el('home').addEventListener('click', () => {
    leaveRoom();
    go('menu');
  });

  function fillWin(m: Match | NetMatch, champion: number): void {
    const won = champion === m.playerId;
    el('win-title').textContent = won ? '¡Victoria!' : 'Derrota';
    el('win-text').textContent = `${won ? 'Llegaste' : `${names[champion]} llegó`} primero a ${GOAL} segundos en la colina.`;
    const rows = byHill(m.state).map((s, n) => {
      const tr = document.createElement('tr');
      tr.style.background = `${PLAYER_SLOTS[s.id]?.color ?? '#ffffff'}44`;
      tr.style.animationDelay = `${0.25 + n * 0.12}s`;
      const cells = [n + 1, names[s.id] + (s.id === m.playerId ? ' (tú)' : ''), Math.floor(s.hill), s.kills, s.deaths];
      for (const v of cells) {
        const td = document.createElement('td');
        td.textContent = String(v);
        tr.append(td);
      }
      return tr;
    });
    el('win-rows').replaceChildren(...rows);
  }

  const skipWin = () => {
    if (phase === 'win' && winT > 0.3 && winT < WIN_TABLE_AT) winT = WIN_TABLE_AT;
  };
  stage.addEventListener('pointerdown', skipWin);

  // --- Cambio de pantalla ---
  function go(next: Phase): void {
    phase = next;
    board = false;
    controls.enabled = next === 'play';
    music.setDucked(next === 'pause');
    if (next !== 'play') controls.releaseAll();
    el('tools').hidden = next !== 'play';
    showScreen(next === 'play' || next === 'win' ? null : next);
    if (next === 'menu') match = null;
    if (next !== 'menu') showNetMsg('');
    if (next === 'lobby') {
      fillLobby();
      el('begin').focus({ preventScroll: true });
    }
    if (next === 'play') {
      canvas.focus({ preventScroll: true });
      controls.lock();
    } else controls.unlock();
    if (next === 'pause') el('cont').focus({ preventScroll: true });
  }

  function startMatch(): void {
    names = PLAYER_SLOTS.map((_, i) => displayName(i === 0 ? prefs.name : '', i));
    match = new Match(map, crypto.getRandomValues(new Uint32Array(1))[0]!);
    renderer.effects.clear();
    snap = true;
    winT = 0;
    go('play');
  }

  // --- Teclas de la interfaz ---
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLInputElement) return;
    const k = e.key.toLowerCase();
    if (k === 'm' && !e.repeat) setSound(!prefs.sound);
    if (phase === 'win' && winT > 0.6) skipWin();
    if (k === 'tab' && phase === 'play') {
      e.preventDefault();
      board = true;
    } else if (k === 'escape') {
      if (phase === 'play') go('pause');
      else if (phase === 'pause') go('play');
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Tab') board = false;
  });
  // Si la ventana pierde el foco se sueltan las teclas (Controls) y se cierra el marcador.
  window.addEventListener('blur', () => (board = false));
  // Si el navegador suelta el mouse durante la partida (Esc, cambio de ventana), se pausa.
  controls.onUnlock = () => {
    if (phase === 'play') go('pause');
  };

  if (import.meta.env.DEV) {
    Object.assign(window, { __game: { renderer, sfx, music, get match() { return match; }, get phase() { return phase; }, get winT() { return winT; } } });
  }

  // --- Bucle ---
  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    if (phase === 'menu' || phase === 'lobby' || !match) renderer.drawMenu(t, phase !== 'menu');
    else {
      const m = match;
      // En línea la partida sigue durante la pausa, con el soldado quieto.
      const online = m instanceof NetMatch;
      if (phase === 'play' || (online && phase === 'pause')) {
        const me = m.state.soldiers[m.playerId]!;
        const take = () => (phase === 'play' ? controls.take(me, renderer.camera.x, renderer.camera.y) : { ...IDLE_INPUT, aim: me.angle });
        const events = m instanceof NetMatch ? m.advance(dt, take, now / 1000) : m.advance(dt, take);
        renderer.onEvents(events, m.state, m.playerId);
        sfx.onEvents(events, m.state.soldiers, me.x, me.y);
        renderer.rain.pace(dt);
        if (m.over) {
          winT = 0;
          renderer.effects.shake = 0;
          go('win');
        }
      }
      if (phase === 'win') {
        winT = renderer.reducedMotion ? Math.max(winT, WIN_TABLE_AT + 0.6) : winT + dt;
        if (winT >= WIN_TABLE_AT + 0.15 && el('win').hidden) {
          fillWin(m, m.state.winner!);
          showScreen('win');
          el('again').focus({ preventScroll: true });
        }
      }
      renderer.draw({
        state: m.state,
        prev: m.prev,
        alpha: m.alpha,
        playerId: m.playerId,
        names,
        dt: phase === 'play' || phase === 'win' ? dt : 0,
        now: t,
        board: phase === 'play' && board,
        snap,
        win: phase === 'win' ? { t: winT, champion: m.state.winner! } : undefined,
        cursor: phase === 'play' && controls.locked ? { x: controls.mouseX, y: controls.mouseY } : undefined,
      });
      snap = false;
    }
    requestAnimationFrame(frame);
  };
  go('menu');
  requestAnimationFrame(frame);

  // Enlace de invitación: #ID abre el cuadro para unirse. Si ya se estuvo en esa sala (recarga), entra solo.
  const invited = normalizeRoomId(location.hash.slice(1));
  if (invited) {
    joinBox.hidden = false;
    joinId.value = invited;
    let known = false;
    try {
      known = sessionStorage.getItem(`eclipse-soldiers:token:${invited}`) !== null;
    } catch {
      /* sin almacenamiento */
    }
    if (known) void joinRoom(invited);
    else el('join-go').focus({ preventScroll: true });
  }
}

main().catch((err: unknown) => {
  console.error(err);
  document.body.textContent = 'No se pudo cargar el juego. Recarga la página.';
});
