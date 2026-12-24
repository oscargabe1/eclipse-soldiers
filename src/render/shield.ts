import { BLACK, SHIELD_RADIUS as R, WHITE } from '../sim/config';
import { shieldAngle } from '../sim/step';
import type { Soldier } from '../sim/types';
import { context, makeCanvas } from './assets';
import { hexToRgb } from './draw-utils';

const TAU = Math.PI * 2;
const cache = new Map<string, { key: string; canvas: HTMLCanvasElement }>();

/** Escudo de un soldado en la partida. */
export const soldierRing = (p: Soldier) => ring(`s${p.id}`, shieldAngle(p));

/**
 * Imagen del escudo de dos mitades (`ring` de la demo), 128 x 128 centrada en el soldado.
 * `slot` identifica la caché: cada escudo que se dibuja a la vez necesita la suya.
 */
export function ring(slot: string, angle: number): HTMLCanvasElement {
  const key = angle.toFixed(2);
  let entry = cache.get(slot);
  if (!entry) cache.set(slot, (entry = { key: '', canvas: makeCanvas(128, 128) }));
  if (entry.key === key) return entry.canvas;
  entry.key = key;
  const q = context(entry.canvas);
  const im = q.createImageData(128, 128);
  const d = im.data;
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const dx = x - 63.5;
      const dy = y - 63.5;
      const r = Math.hypot(dx, dy);
      if (r < 34 || r > 63) continue;
      let t = Math.atan2(dy, dx) - angle;
      t = Math.abs(((((t + Math.PI) % TAU) + TAU) % TAU) - Math.PI);
      const front = t < Math.PI / 2;
      const C = front ? WHITE : BLACK;
      const e = Math.max(0, 4 - Math.abs(t - Math.PI / 2) * r);
      const b = Math.abs(r - R);
      const w = front ? 3.4 : 4.2;
      let c = C.rim;
      let al = 0;
      if (b <= w && !e) {
        al = 255;
        if (b <= w - 1.4 && Math.abs(t - Math.PI / 2) * r > 5) c = C.core;
      } else {
        const n = Math.hypot(Math.max(0, b - w), e);
        const v = 1 - n / 8;
        if (v > 0) al = (Math.floor(v * v * 3.4 + ((x + y) % 2 ? 0.55 : 0.1)) / 4) * 200;
        else if (r < R && (x + y) % 2 && r > 42) {
          c = C.core;
          al = 30;
        }
      }
      if (al) {
        const i = (y * 128 + x) * 4;
        const h = hexToRgb(c);
        d[i] = h[0];
        d[i + 1] = h[1];
        d[i + 2] = h[2];
        d[i + 3] = al;
      }
    }
  }
  q.putImageData(im, 0, 0);
  return entry.canvas;
}
