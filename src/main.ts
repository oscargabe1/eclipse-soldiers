import arcosJson from '../public/assets/mapa-arcos.json';
import { Music } from './audio/music';
import { Sfx } from './audio/sfx';
import { Controls } from './input/controls';
import { Match } from './match';
import { imageUrl, loadAssets } from './render/assets';
import { Renderer, WIN_TABLE_AT } from './render/renderer';
import { byHill } from './render/scoreboard';
import { newSessionId } from './session/id';
import { AMBIENCE, AMBIENCES, GOAL, PLAYER_SLOTS } from './sim/config';
import { buildMap, type MapJson } from './sim/map';
import { displayName } from './ui/names';
import { prefs } from './ui/prefs';
import { copyText, el, showScreen } from './ui/screens';

type Phase = 'menu' | 'lobby' | 'play' | 'pause' | 'win';

/** Si un cuadro tarda mucho (pestaña oculta), no se intenta alcanzar todo el tiempo perdido. */
const MAX_FRAME = 0.25;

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
  let match: Match | null = null;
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
  el('play').addEventListener('click', () => go('lobby'));

  // --- Sala de espera ---
  el<HTMLImageElement>('lobby-map').src = imageUrl(AMBIENCES[AMBIENCE].image);
  el('begin').addEventListener('click', () => startMatch());
  el('back').addEventListener('click', () => go('menu'));

  function fillLobby(): void {
    el('sid2').textContent = sid.textContent;
    const rows = PLAYER_SLOTS.map((slot, i) => {
      const d = document.createElement('div');
      d.className = 'seat';
      d.style.setProperty('--c', slot.color);
      const c = document.createElement('canvas');
      renderer.portrait(c, i);
      const n = document.createElement('b');
      n.textContent = displayName(i === 0 ? prefs.name : '', i);
      const t = document.createElement('span');
      t.textContent = i === 0 ? 'Tú, listo' : 'NPC';
      if (i === 0) t.className = 'ok';
      d.append(c, n, t);
      return d;
    });
    el('seats').replaceChildren(...rows);
  }

  // --- Pausa ---
  el('cont').addEventListener('click', () => go('play'));
  el('quit').addEventListener('click', () => go('menu'));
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
  el('again').addEventListener('click', () => startMatch());
  el('home').addEventListener('click', () => go('menu'));

  function fillWin(m: Match, champion: number): void {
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
    if (next === 'lobby') {
      fillLobby();
      el('begin').focus({ preventScroll: true });
    }
    if (next === 'play') canvas.focus({ preventScroll: true });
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
      if (phase === 'play') {
        const me = m.state.soldiers[m.playerId]!;
        const events = m.advance(dt, () => controls.take(me, renderer.camera.x, renderer.camera.y));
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
      });
      snap = false;
    }
    requestAnimationFrame(frame);
  };
  go('menu');
  requestAnimationFrame(frame);
}

main().catch((err: unknown) => {
  console.error(err);
  document.body.textContent = 'No se pudo cargar el juego. Recarga la página.';
});
