import { BLACK, BULLET_SPEED, EDGE, GOAL, PLAYER_SLOTS, SHIELD_RADIUS as R, WHITE, WORLD_H, WORLD_W } from '../sim/config';
import type { Bullet, GameState, SimEvent, Soldier } from '../sim/types';
import type { Assets } from './assets';
import { context } from './assets';
import type { TouchPad } from '../input/touch';
import { Camera, fitTouchView, fitView, type View } from './camera';
import { crosshair, disc } from './draw-utils';
import { ease, rays } from './eclipse';
import { drawText, textWidth, tint } from './font';
import { Hud } from './hud';
import { Effects, HURT_TINT } from './effects';
import { Rain } from './rain';
import { drawBoard, drawSmallScore } from './scoreboard';
import { ring, soldierRing } from './shield';
import { TouchHud } from './touch-hud';

const TAU = Math.PI * 2;
const pal = (c: 'white' | 'black') => (c === 'white' ? WHITE : BLACK);

/** Posiciones del paso anterior, para interpolar. */
export interface Snapshot {
  soldiers: { x: number; y: number }[];
  bullets: Map<number, { x: number; y: number }>;
}

export function snapshot(state: GameState): Snapshot {
  return {
    soldiers: state.soldiers.map((s) => ({ x: s.x, y: s.y })),
    bullets: new Map(state.bullets.map((b) => [b.id, { x: b.x, y: b.y }])),
  };
}

/** Todo lo que hace falta para dibujar un cuadro de la partida. */
export interface Frame {
  state: GameState;
  prev: Snapshot | null;
  alpha: number;
  playerId: number;
  names: readonly string[];
  dt: number;
  /** Reloj en segundos para la lluvia. */
  now: number;
  /** Marcador de Tab abierto. */
  board: boolean;
  /** Centrar la cámara de golpe (inicio de partida). */
  snap?: boolean;
  /** Animación de fin de partida en curso. */
  win?: { t: number; champion: number };
  /** Mira del mouse capturado, en píxeles de la vista. */
  cursor?: { x: number; y: number };
  /** Modo táctil: palancas y botones en lugar del HUD de teclado. */
  touch?: TouchPad;
}

/** Momento en que el ganador se mueve a un lado y entra la tabla. */
export const WIN_TABLE_AT = 2.5;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Desplazamiento del sprite durante el golpe: [giro, avance]. */
function swing(p: Soldier): [number, number] {
  const t = p.meleeT;
  if (!(t < 0.3)) return [0, 0];
  if (t < 0.08) return [(-0.75 * t) / 0.08, (-3 * t) / 0.08];
  if (t < 0.15) return [-0.75 + (1.6 * (t - 0.08)) / 0.07, -3 + (17 * (t - 0.08)) / 0.07];
  return [0.85 * (1 - (t - 0.15) / 0.15), 14 * (1 - (t - 0.15) / 0.15)];
}

export class Renderer {
  readonly camera = new Camera();
  readonly hud = new Hud();
  readonly effects = new Effects();
  readonly rain = new Rain();
  readonly touchHud = new TouchHud();
  view: View = { width: 640, height: 360, scale: 2 };
  reducedMotion = false;
  private g: CanvasRenderingContext2D;

  constructor(
    private canvas: HTMLCanvasElement,
    private assets: Assets,
  ) {
    this.g = context(canvas);
  }

  /** Ajusta el canvas a la ventana. En modo táctil se ve menos mapa para que todo se vea más grande. */
  resize(screenW: number, screenH: number, touch = false): void {
    this.view = touch ? fitTouchView(screenW, screenH) : fitView(screenW, screenH);
    this.canvas.width = this.view.width;
    this.canvas.height = this.view.height;
    this.canvas.style.width = `${this.view.width * this.view.scale}px`;
    this.canvas.style.height = `${this.view.height * this.view.scale}px`;
    this.g.imageSmoothingEnabled = false;
  }

  onEvents(events: SimEvent[], state: GameState, playerId: number): void {
    for (const e of events) if (e.type === 'denied' && e.id === playerId) this.hud.deny(e.action);
    this.effects.onEvents(events, state);
  }

  // --- Partida ---

  draw(f: Frame): void {
    const { g, assets, view } = this;
    const { state, prev, alpha } = f;
    // Soldados y balas en su posición interpolada entre el paso anterior y el actual.
    const soldiers = state.soldiers.map((s, i) => {
      const p = prev?.soldiers[i];
      if (f.win || !p || Math.hypot(s.x - p.x, s.y - p.y) > 60) return s;
      return { ...s, x: lerp(p.x, s.x, alpha), y: lerp(p.y, s.y, alpha) };
    });
    const bullets = state.bullets.map((b) => {
      const p = prev?.bullets.get(b.id);
      if (f.win || !p) return b;
      return { ...b, x: lerp(p.x, b.x, alpha), y: lerp(p.y, b.y, alpha) };
    });
    const me = soldiers[f.playerId]!;
    if (f.snap) this.camera.snap(view, me.x, me.y);
    else if (!f.win) this.camera.follow(view, me.x, me.y, f.dt);
    this.hud.update(f.dt);
    this.effects.update(f.dt, state, f.win ? 0.5 : 1);
    const wet = !f.win && !this.reducedMotion;

    g.imageSmoothingEnabled = false;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0d0a09';
    g.fillRect(0, 0, view.width, view.height);
    if (f.win) {
      const champ = state.soldiers[f.win.champion]!;
      const z = this.winZoom(f.win.t);
      g.scale(z, z);
      g.translate(-(champ.x - this.winX(f.win.t) / z), -(champ.y - this.winY(f.win.t) / z));
    } else {
      const [sx, sy] = this.effects.shakeOffset(this.reducedMotion);
      g.translate(sx - Math.round(this.camera.x), sy - Math.round(this.camera.y));
    }

    // Capas: piso, salpicaduras, colina, manchas, soldados, lluvia, escudos y efectos, balas, partículas.
    g.drawImage(assets.background, -EDGE, -EDGE);
    if (wet) this.rain.splashes(g, view, this.camera.x, this.camera.y, f.now);
    this.hill(state);
    this.effects.drawDecals(g);
    for (const p of soldiers) this.soldier(p, true);
    if (wet) this.rain.drops(g, view, this.camera.x, this.camera.y, f.now);
    for (const p of soldiers) this.soldier(p, false);
    for (const b of bullets) this.bullet(b);
    this.effects.drawParticles(g, state);
    if (f.touch && !f.win) this.touchHud.aimLine(g, f.touch, me, state.map);

    g.setTransform(1, 0, 0, 1, 0, 0);
    if (f.win) {
      this.winOverlay(state, f.win.t, f.win.champion, f.playerId, f.names);
      return;
    }
    if (f.touch) {
      this.touchHud.draw(g, assets, view, f.touch, this.hud, state, f.names, f.playerId, f.now);
      return;
    }
    this.hud.draw(g, assets, view, state.soldiers[f.playerId]!);
    if (f.board) drawBoard(g, assets, view, state, f.names, f.playerId);
    else drawSmallScore(g, assets, state, f.names, f.playerId);
    if (f.cursor) crosshair(g, f.cursor.x, f.cursor.y);
  }

  /** Borde de la colina del color de quien suma; parpadea con varios colores si está en pausa. */
  private hill(state: GameState): void {
    const { g } = this;
    const inside = state.inside;
    const { hillX, hillY, hillRadius } = state.map;
    if (!inside.length || (inside.length > 1 && state.time % 0.6 >= 0.42)) return;
    for (let i = 0; i < 96; i++) {
      if (i % 4 === 3) continue;
      const a = (i / 96) * TAU;
      const id = inside[(i >> 2) % inside.length]!;
      g.fillStyle = PLAYER_SLOTS[id]?.color ?? '#fff';
      g.fillRect(
        Math.round(hillX + Math.cos(a) * (hillRadius + 5)) - 2,
        Math.round(hillY + Math.sin(a) * (hillRadius + 5)) - 2,
        4,
        4,
      );
    }
  }

  private sprite(img: CanvasImageSource, p: Soldier, ox = 0, oy = 0): void {
    const { g } = this;
    const [w, f] = swing(p);
    g.save();
    g.translate(Math.round(p.x + ox + Math.cos(p.angle) * f), Math.round(p.y + oy + Math.sin(p.angle) * f));
    g.rotate(p.angle + w + Math.PI / 2);
    g.drawImage(img, -56, -56);
    g.restore();
  }

  /**
   * Un soldado en dos pasadas, como la demo: `body` dibuja sombra y cuerpo (debajo de la lluvia);
   * la otra pasada dibuja marca de munición, tinte rojo, escudo y sus efectos (encima de la lluvia).
   */
  private soldier(p: Soldier, body: boolean): void {
    if (!p.alive) return;
    if (p.bornT < 0.8 && Math.floor(p.bornT * 14) % 2) return;
    const { g } = this;
    const img = this.assets.soldiers[p.id % this.assets.soldiers.length]!;
    if (body) {
      g.globalAlpha = 0.42;
      this.sprite(tint(img, '#0c0b12', 1, `shadow${p.id}`), p, 12, -9);
      g.globalAlpha = 1;
      this.sprite(img, p);
      return;
    }
    const red = Math.max(0, HURT_TINT - p.hurtT);
    const j = red > 0.2 && !this.reducedMotion ? Math.round(Math.random() * 2 - 1) : 0;
    // marca del color de munición sobre el rifle
    const [w, f] = swing(p);
    g.save();
    g.translate(Math.round(p.x + j + Math.cos(p.angle) * f), Math.round(p.y + Math.sin(p.angle) * f));
    g.rotate(p.angle + w);
    g.fillStyle = p.ammo === 'white' ? '#fff' : BLACK.rim;
    g.fillRect(21, 7, 10, 3);
    g.restore();
    // daño: se tiñe de rojo semitransparente 0.32 s
    if (red > 0) {
      g.globalAlpha = Math.min(1, red / 0.2);
      this.sprite(tint(img, '#ff1c10', 0.62, `red${p.id}`), p, j);
      g.globalAlpha = 1;
    }
    g.drawImage(soldierRing(p), Math.round(p.x - 64), Math.round(p.y - 64));
    this.effects.drawOnSoldier(g, p);
  }

  private bullet(s: Bullet): void {
    const { g } = this;
    const C = pal(s.color);
    for (let i = 1; i < 8; i++) {
      g.globalAlpha = 0.7 - i * 0.09;
      g.fillStyle = C.rim;
      const L = Math.min(i * 3.5, s.t * BULLET_SPEED);
      g.fillRect(Math.round(s.x - s.dx * L - 1), Math.round(s.y - s.dy * L - 1), 2, 2);
    }
    g.globalAlpha = 1;
    if (s.color === 'white') {
      for (const [r, c] of [
        [4.4, C.rim],
        [2.8, C.core],
      ] as const)
        for (let i = -4; i <= 4; i++) disc(g, s.x + s.dx * i, s.y + s.dy * i, r, c);
    } else {
      for (const [m, n, c] of [
        [11, 6, C.rim],
        [7.5, 3.4, C.core],
      ] as const) {
        g.fillStyle = c;
        for (let v = -11; v <= 11; v++)
          for (let u = -11; u <= 11; u++) {
            const a = Math.abs(u * s.dx + v * s.dy) / m;
            const b = Math.abs(-u * s.dy + v * s.dx) / n;
            if (a + b < 1) g.fillRect(Math.round(s.x) + u, Math.round(s.y) + v, 1, 1);
          }
      }
    }
  }

  // --- Fin de partida (`drawWin` de la demo) ---

  private wide = () => this.view.width > 560;
  private slide = (t: number) => ease((t - WIN_TABLE_AT) / 0.6);
  private winZoom = (t: number) => 1 + 1.1 * ease(t / 1.1);
  private winX = (t: number) => this.view.width * (this.wide() ? 0.5 - 0.25 * this.slide(t) : 0.5);
  private winY = (t: number) =>
    this.view.height * (this.wide() ? 0.56 - 0.06 * this.slide(t) : 0.56 - 0.37 * this.slide(t));

  private winOverlay(state: GameState, t: number, champion: number, playerId: number, names: readonly string[]): void {
    const { g, view, assets } = this;
    const p = state.soldiers[champion]!;
    const z = this.winZoom(t);
    const x = this.winX(t);
    const y = this.winY(t);
    const c = PLAYER_SLOTS[champion]?.color ?? '#fff';
    const k = ease((t - 0.25) / 0.7);
    g.fillStyle = `rgba(14,10,8,${0.78 * k})`;
    g.fillRect(0, 0, view.width, view.height);
    if (k > 0) {
      // el escudo se vuelve un eclipse con rayos
      rays(g, x, y, R * z + 6, p.angle, this.reducedMotion ? 0 : t * 1.6, k * 1.25 * (1 + 0.8 * Math.max(0, 1 - (t - 0.4) * 2.2)));
      g.globalAlpha = k * 0.8;
      disc(g, x, y, R * z - 2, '#0d0a09');
      g.globalAlpha = 1;
    }
    g.save();
    g.translate(x, y);
    g.scale(z, z);
    g.translate(-p.x, -p.y);
    const shown = { ...p, alive: true, bornT: 9, meleeT: 9, hurtT: 9 };
    this.soldier(shown, true);
    this.soldier(shown, false);
    g.restore();
    // onda del color del ganador
    if (t < 0.9) {
      const q = t / 0.9;
      g.globalAlpha = 1 - q;
      g.fillStyle = c;
      for (let i = 0; i < 120; i++) {
        const a = (i / 120) * TAU;
        const d = R * z + q * view.width * 0.55;
        g.fillRect(Math.round(x + Math.cos(a) * d) - 3, Math.round(y + Math.sin(a) * d) - 3, 6, 6);
      }
      g.globalAlpha = 1;
    }
    // destello
    if (t < 0.12) {
      g.fillStyle = `rgba(255,251,224,${(1 - t / 0.12) * 0.8})`;
      g.fillRect(0, 0, view.width, view.height);
    }
    // cae el título, después el nombre y sus segundos
    const o = 1 - this.slide(t);
    const h = t - 0.75;
    if (h > 0 && o > 0) {
      const won = champion === playerId;
      const title = won ? '¡VICTORIA!' : 'DERROTA';
      const m = Math.max(2, Math.min(6, Math.floor(view.width / 110)));
      const f = 1 + Math.max(0, 1 - h / 0.16) * 1.2;
      const yy = Math.max(8, Math.round(y - R * z - 52 - 11 * m));
      const W2 = textWidth(title, m);
      g.globalAlpha = Math.min(1, h / 0.1) * o;
      g.save();
      g.translate(view.width / 2, yy + 5.5 * m);
      g.scale(f, f);
      drawText(g, assets, title, Math.round(-W2 / 2) + m, -5.5 * m + m, '#14110f', m);
      drawText(g, assets, title, Math.round(-W2 / 2), -5.5 * m, won ? '#ffd23f' : '#ff7a5c', m);
      g.restore();
      if (h > 0.5) {
        const u = `${names[champion] ?? ''}  ${GOAL} SEGUNDOS`;
        const w = textWidth(u) + 20;
        const by = Math.min(view.height - 26, Math.round(y + R * z + 48));
        g.globalAlpha = Math.min(1, (h - 0.5) / 0.2) * o;
        g.fillStyle = '#14110f';
        g.fillRect(Math.round(view.width / 2 - w / 2), by, w, 19);
        g.fillStyle = c;
        g.fillRect(Math.round(view.width / 2 - w / 2), by, 4, 19);
        drawText(g, assets, u, view.width / 2 + 2, by + 4, '#fff', 1, 'c');
      }
      g.globalAlpha = 1;
    }
  }

  // --- Inicio y sala de espera ---

  /** Fondo del inicio: el mapa se desplaza despacio y a la derecha un soldado con su eclipse. */
  drawMenu(t: number, plain: boolean): void {
    const { g, view, assets } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    const k = this.reducedMotion ? 0 : t;
    g.drawImage(
      assets.background,
      -Math.round((WORLD_W + 2 * EDGE - view.width) * (0.5 + 0.25 * Math.sin(k * 0.05))),
      -Math.round((WORLD_H + 2 * EDGE - view.height) * (0.5 + 0.25 * Math.cos(k * 0.04))),
    );
    g.fillStyle = 'rgba(20,14,10,.62)';
    g.fillRect(0, 0, view.width, view.height);
    if (plain) return;
    const wide = view.width > 520;
    const x = Math.round(view.width * (wide ? 0.73 : 0.5));
    const y = Math.round(view.height * 0.5);
    const z = 2;
    const a = -Math.PI / 2 + 0.5 + Math.sin(k * 0.4) * 0.35;
    rays(g, x, y, R * z + 8, a, k);
    disc(g, x, y, R * z, '#0d0a09');
    g.drawImage(ring('menu', a), x - 64 * z, y - 64 * z, 128 * z, 128 * z);
    g.save();
    g.translate(x, y);
    g.rotate(a + Math.PI / 2);
    g.drawImage(assets.soldiers[0]!, -56 * z, -56 * z, 112 * z, 112 * z);
    g.restore();
  }

  /** Retrato de un lugar de la sala: escudo y soldado mirando hacia arriba, en un canvas de 128. */
  portrait(target: HTMLCanvasElement, slot: number): void {
    target.width = target.height = 128;
    const q = context(target);
    q.drawImage(ring(`seat${slot}`, -Math.PI / 2), 0, 0);
    q.drawImage(this.assets.soldiers[slot]!, 8, 12);
  }
}
