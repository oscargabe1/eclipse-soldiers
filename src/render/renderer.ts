import { BLACK, BULLET_SPEED, EDGE, PLAYER_SLOTS, WHITE } from '../sim/config';
import type { Bullet, GameState, SimEvent, Soldier } from '../sim/types';
import type { Assets } from './assets';
import { context } from './assets';
import { Camera, fitView, type View } from './camera';
import { disc } from './draw-utils';
import { tint } from './font';
import { Hud } from './hud';
import { ring } from './shield';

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
  view: View = { width: 640, height: 360, scale: 2 };
  private g: CanvasRenderingContext2D;

  constructor(
    private canvas: HTMLCanvasElement,
    private assets: Assets,
  ) {
    this.g = context(canvas);
  }

  /** Ajusta el canvas a la ventana. */
  resize(screenW: number, screenH: number): void {
    this.view = fitView(screenW, screenH);
    this.canvas.width = this.view.width;
    this.canvas.height = this.view.height;
    this.canvas.style.width = `${this.view.width * this.view.scale}px`;
    this.canvas.style.height = `${this.view.height * this.view.scale}px`;
    this.g.imageSmoothingEnabled = false;
  }

  onEvents(events: SimEvent[], playerId: number): void {
    for (const e of events) if (e.type === 'denied' && e.id === playerId) this.hud.deny(e.action);
  }

  draw(state: GameState, prev: Snapshot | null, alpha: number, playerId: number, dt: number, snap = false): void {
    const { g, assets, view } = this;
    // Soldados y balas en su posición interpolada entre el paso anterior y el actual.
    const soldiers = state.soldiers.map((s, i) => {
      const p = prev?.soldiers[i];
      if (!p || Math.hypot(s.x - p.x, s.y - p.y) > 60) return s;
      return { ...s, x: lerp(p.x, s.x, alpha), y: lerp(p.y, s.y, alpha) };
    });
    const bullets = state.bullets.map((b) => {
      const p = prev?.bullets.get(b.id);
      if (!p) return b;
      return { ...b, x: lerp(p.x, b.x, alpha), y: lerp(p.y, b.y, alpha) };
    });
    const me = soldiers[playerId]!;
    if (snap) this.camera.snap(view, me.x, me.y);
    else this.camera.follow(view, me.x, me.y, dt);
    this.hud.update(dt);

    g.imageSmoothingEnabled = false;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0d0a09';
    g.fillRect(0, 0, view.width, view.height);
    g.translate(-Math.round(this.camera.x), -Math.round(this.camera.y));
    g.drawImage(assets.background, -EDGE, -EDGE);
    this.hill(state);
    for (const p of soldiers) this.soldier(p, true);
    for (const p of soldiers) this.soldier(p, false);
    for (const b of bullets) this.bullet(b);

    g.setTransform(1, 0, 0, 1, 0, 0);
    this.hud.draw(g, assets, view, state.soldiers[playerId]!);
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
      g.fillRect(Math.round(hillX + Math.cos(a) * (hillRadius + 5)) - 2, Math.round(hillY + Math.sin(a) * (hillRadius + 5)) - 2, 4, 4);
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

  private soldier(p: Soldier, shadow: boolean): void {
    if (!p.alive) return;
    if (p.bornT < 0.8 && Math.floor(p.bornT * 14) % 2) return;
    const { g } = this;
    const img = this.assets.soldiers[p.id % this.assets.soldiers.length]!;
    if (shadow) {
      g.globalAlpha = 0.42;
      this.sprite(tint(img, '#0c0b12', 1, `shadow${p.id}`), p, 12, -9);
      g.globalAlpha = 1;
      return;
    }
    this.sprite(img, p);
    // marca del color de munición sobre el rifle
    const [w, f] = swing(p);
    g.save();
    g.translate(Math.round(p.x + Math.cos(p.angle) * f), Math.round(p.y + Math.sin(p.angle) * f));
    g.rotate(p.angle + w);
    g.fillStyle = p.ammo === 'white' ? '#fff' : BLACK.rim;
    g.fillRect(21, 7, 10, 3);
    g.restore();
    g.drawImage(ring(p), Math.round(p.x - 64), Math.round(p.y - 64));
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
}
