import arcosJson from '../public/assets/mapa-arcos.json';
import { Music } from './audio/music';
import { Sfx } from './audio/sfx';
import { Controls } from './input/controls';
import { TouchPad } from './input/touch';
import { TouchInput } from './input/touch-dom';
import { touchLayout, type Insets } from './input/touch-layout';
import { TouchMode } from './input/touch-mode';
import { Match } from './match';
import { NetMatch } from './net/net-match';
import { type ErrorCode, type SnapMsg } from './net/protocol';
import { Session, type EnterResult } from './net/session';
import { imageUrl, loadAssets } from './render/assets';
import { Renderer, WIN_TABLE_AT } from './render/renderer';
import { byHill } from './render/scoreboard';
import { newSessionId, normalizeRoomId } from './session/id';
import { AMBIENCE, AMBIENCES, GOAL, PLAYER_SLOTS } from './sim/config';
import { buildMap, type MapJson } from './sim/map';
import { pickNpcNames } from './sim/names';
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

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

async function main(): Promise<void> {
  const canvas = el<HTMLCanvasElement>('game');
  const stage = el('stage');
  const assets = await loadAssets();
  const renderer = new Renderer(canvas, assets);
  const controls = new Controls(canvas, () => renderer.view);
  const touchMode = new TouchMode();
  const pad = new TouchPad();
  const touchInput = new TouchInput(canvas, pad);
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
  /** Nombres de los NPC en partida local, por lugar. Se sortean al pulsar Jugar. */
  let npcNames: string[] = [];
  let board = false;
  let snap = false;
  let winT = 0;

  /**
   * Ajusta el escenario a la ventana. En modo táctil, si el teléfono está vertical fuera del inicio, el escenario
   * se gira 90° para jugar en horizontal (Safari en iPhone no deja bloquear la orientación).
   */
  const safe = el('safe');
  const fit = () => {
    const touch = touchMode.active;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rot = touch && vh > vw && phase !== 'menu';
    touchInput.rotated = rot;
    stage.classList.toggle('rot', rot);
    let w = stage.clientWidth;
    let h = stage.clientHeight;
    if (touch) {
      w = rot ? vh : vw;
      h = rot ? vw : vh;
      stage.style.width = `${w}px`;
      stage.style.height = `${h}px`;
      stage.style.transform = rot ? `translateX(${vw}px) rotate(90deg)` : '';
    } else stage.style.width = stage.style.height = stage.style.transform = '';
    // Área segura (muesca, barra de inicio), girada junto con el escenario.
    const c = getComputedStyle(safe);
    const v = (side: 'Top' | 'Right' | 'Bottom' | 'Left') => parseFloat(c[`padding${side}`]) || 0;
    const inset: Insets = rot
      ? { top: v('Right'), right: v('Bottom'), bottom: v('Left'), left: v('Top') }
      : { top: v('Top'), right: v('Right'), bottom: v('Bottom'), left: v('Left') };
    for (const [k, px] of Object.entries(inset)) stage.style.setProperty(`--safe-${k}`, `${px}px`);
    stage.classList.toggle('short', touch && h < 350);
    renderer.resize(w, h, touch);
    pad.setLayout(touchLayout(w, h, inset), renderer.view.scale);
  };
  new ResizeObserver(fit).observe(stage);
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);
  touchMode.onChange = () => {
    pad.releaseAll();
    controls.releaseAll();
    fit();
  };
  pad.onButton = (id) => {
    if (id === 'pause' && phase === 'play') go('pause');
  };

  /** Android: pantalla completa y horizontal al empezar. Puede fallar o no existir (iPhone): se sigue sin ella. */
  const growFullscreen = () => {
    if (!touchMode.active || document.fullscreenElement) return;
    const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    document.documentElement
      .requestFullscreen?.({ navigationUI: 'hide' })
      .then(() => orientation?.lock?.('landscape'))
      .catch(() => {});
  };

  // --- Inicio ---
  const nameInput = el<HTMLInputElement>('name');
  nameInput.value = prefs.name;
  nameInput.addEventListener('input', () => (prefs.name = nameInput.value));
  const sid = el('sid');
  sid.textContent = newSessionId();
  el('newid').addEventListener('click', () => (sid.textContent = newSessionId()));
  el('copy').addEventListener('click', (e) => copyText(e.currentTarget as HTMLButtonElement, sid));
  el('copy2').addEventListener('click', (e) => copyText(e.currentTarget as HTMLButtonElement, el('sid2')));
  el('play').addEventListener('click', () => {
    growFullscreen();
    void hostRoom();
  });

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
    // Nombres para la partida local (sin servidor); en línea los pone el servidor.
    npcNames = ['', ...pickNpcNames(PLAYER_SLOTS.length - 1, (n) => crypto.getRandomValues(new Uint32Array(1))[0]! % n)];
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
    if (!id) return showNetMsg('Ese id no es válido: son 4 letras o números.');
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
  el('join-go').addEventListener('click', () => {
    growFullscreen();
    void joinRoom(joinId.value);
  });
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
  // Celular: compartir el enlace sin mostrarlo. Con http://192.168… no hay share ni portapapeles: se muestra seleccionado.
  const shareBtn = el<HTMLButtonElement>('share');
  shareBtn.addEventListener('click', async () => {
    const url = inviteLink();
    if (window.isSecureContext && navigator.share) {
      try {
        await navigator.share({ title: 'Eclipse Soldiers', text: 'Únete a mi partida de Eclipse Soldiers', url });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      shareBtn.textContent = 'Enlace copiado';
      setTimeout(() => (shareBtn.textContent = 'Compartir enlace'), 1500);
    } catch {
      el('link').textContent = url;
      el('lobby').classList.add('manual');
      getSelection()?.selectAllChildren(el('link'));
    }
  });

  const localName = (i: number) => (i === 0 ? displayName(prefs.name, 0) : (npcNames[i] ?? displayName('', i)));

  function seatLabel(i: number): [string, string, boolean] {
    if (!session.active) return [localName(i), i === 0 ? 'Tú, listo' : 'NPC', i === 0];
    const seat = session.seats[i];
    const host = i === session.host ? ' (anfitrión)' : '';
    if (!seat) return ['', 'NPC', false];
    if (i === session.you) return [seat.name, `Tú, listo${host}`, true];
    if (!seat.human) return [seat.name, 'NPC', false];
    return [seat.name, (seat.connected ? 'Conectado' : 'Reconectando…') + host, seat.connected];
  }

  function fillLobby(): void {
    el('sid2').textContent = session.room ?? sid.textContent;
    el('invite').hidden = !session.active;
    shareBtn.hidden = !session.active;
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
    touchInput.enabled = next === 'play';
    pad.releaseAll();
    music.setDucked(next === 'pause');
    if (next !== 'play') controls.releaseAll();
    el('tools').hidden = next !== 'play';
    showScreen(next === 'play' || next === 'win' ? null : next);
    if (next === 'menu') match = null;
    if (next !== 'menu') showNetMsg('');
    if (next === 'lobby') {
      el('lobby').classList.remove('manual');
      fillLobby();
      el('begin').focus({ preventScroll: true });
    }
    if (next === 'play') {
      canvas.focus({ preventScroll: true });
      if (!touchMode.active) controls.lock();
    } else controls.unlock();
    if (next === 'pause' && !touchMode.active) el('cont').focus({ preventScroll: true });
    fit();
  }

  function startMatch(): void {
    names = PLAYER_SLOTS.map((_, i) => localName(i));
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
  // Celular: al ocultar la pestaña o salir de pantalla completa se pausa la partida local
  // (en línea solo se sueltan los controles, eso lo hace TouchInput). Al volver se reanuda el audio.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) sfx.unlock();
    else if (touchMode.active && phase === 'play' && !(match instanceof NetMatch)) go('pause');
  });
  let wasFullscreen = false;
  document.addEventListener('fullscreenchange', () => {
    const now = !!document.fullscreenElement;
    if (wasFullscreen && !now && touchMode.active && phase === 'play') go('pause');
    wasFullscreen = now;
    fit();
  });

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
        const take = () =>
          phase !== 'play'
            ? { ...IDLE_INPUT, aim: me.angle }
            : touchMode.active
              ? pad.take(me)
              : controls.take(me, renderer.camera.x, renderer.camera.y);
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
        touch: touchMode.active ? pad : undefined,
        snap,
        win: phase === 'win' ? { t: winT, champion: m.state.winner! } : undefined,
        cursor: phase === 'play' && controls.locked && !touchMode.active ? { x: controls.mouseX, y: controls.mouseY } : undefined,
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
