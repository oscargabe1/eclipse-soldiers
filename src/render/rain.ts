import { AMBIENCE, AMBIENCES, WORLD_H, WORLD_W } from '../sim/config';
import { makeCanvas, context } from './assets';
import type { View } from './camera';

// Tormenta: gotas y salpicaduras dibujadas por código (`rain`, `splash` y `pace` de la demo).
// Cada gota y cada salpicadura se dibuja una vez en un canvas aparte y luego se copia.

/** Las cantidades del ambiente son por cada 640 x 360 px visibles. */
const AREA = 640 * 360;
/** Cuadros lentos seguidos antes de bajar la cantidad de gotas. */
const SLOW_FRAMES = 45;
const SLOW_FRAME_TIME = 0.026;

const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

function pixels(w: number, h: number, paint: (q: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = makeCanvas(w, h);
  const q = context(c);
  q.fillStyle = '#a4b6d3';
  paint(q);
  return c;
}

export class Rain {
  private amb = AMBIENCES[AMBIENCE];
  /** Calidad: baja 40% cada vez que los cuadros van lentos de forma seguida. */
  quality = 1;
  private slow = 0;
  private drop: HTMLCanvasElement | null = null;
  private rings: HTMLCanvasElement[] = [];

  private sprites(): void {
    if (this.drop) return;
    this.drop = pixels(6, 16, (q) => {
      for (let j = 0; j < 7; j++) q.fillRect(Math.round(5 - j * 0.62), j * 2, 1, 2);
    });
    this.rings = [0, 1, 2, 3, 4, 5].map((k) =>
      pixels(15, 15, (q) => {
        q.globalAlpha = 1 - k / 6;
        const u = 1.5 + k * 0.85;
        for (let b = 0; b < 8; b++) q.fillRect(Math.round(7 + Math.cos(b * 0.785) * u), Math.round(7 + Math.sin(b * 0.785) * u * 0.8), 1, 1);
      }),
    );
  }

  /** Mide el ritmo de cuadros durante la partida. */
  pace(dt: number): void {
    if (dt > SLOW_FRAME_TIME) this.slow++;
    else this.slow = Math.max(0, this.slow - 0.5);
    if (this.slow > SLOW_FRAMES && this.quality > 0.2) {
      this.quality *= 0.6;
      this.slow = 0;
    }
  }

  /** Salpicaduras en el piso, en coordenadas del mundo. */
  splashes(g: CanvasRenderingContext2D, view: View, camX: number, camY: number, now: number): void {
    if (!this.amb.splashes) return;
    this.sprites();
    const n = Math.round(((view.width * view.height) / AREA) * this.amb.splashes * this.quality);
    const x0 = Math.floor(camX);
    const y0 = Math.floor(camY);
    const VW = view.width;
    const VH = view.height;
    g.globalAlpha = this.amb.opacity;
    for (let i = 0; i < n; i++) {
      const u = now * 2.4 + hash(i) * 9;
      const k = Math.floor(u);
      const m = i * 31 + k * 7.3;
      let x = hash(m) * (WORLD_W + 80) - 40;
      let y = hash(m + 0.37) * (WORLD_H + 80) - 40;
      x = x0 + ((((x - x0) % VW) + VW) % VW);
      y = y0 + ((((y - y0) % VH) + VH) % VH);
      if (x < 0 || y < 0 || x > WORLD_W || y > WORLD_H) continue;
      g.drawImage(this.rings[Math.floor((u - k) * 6)]!, Math.round(x) - 7, Math.round(y) - 7);
    }
    g.globalAlpha = 1;
  }

  /** Gotas cayendo sobre la vista, en coordenadas del mundo. */
  drops(g: CanvasRenderingContext2D, view: View, camX: number, camY: number, now: number): void {
    if (!this.amb.drops) return;
    this.sprites();
    const n = Math.round(((view.width * view.height) / AREA) * this.amb.drops * this.quality);
    const x0 = Math.floor(camX);
    const y0 = Math.floor(camY);
    const VW = view.width;
    const VH = view.height;
    g.globalAlpha = this.amb.opacity;
    for (let i = 0; i < n; i++) {
      const v = 0.8 + hash(i + 0.5) * 0.4;
      let x = hash(i) * VW * 3 + now * this.amb.dropVX * v - x0;
      let y = hash(i + 0.21) * VH * 3 + now * this.amb.dropVY * v - y0;
      x = x0 + (((x % VW) + VW) % VW);
      y = y0 + (((y % VH) + VH) % VH);
      g.drawImage(this.drop!, Math.round(x), Math.round(y));
    }
    g.globalAlpha = 1;
  }
}
