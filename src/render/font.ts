import { context, makeCanvas } from './assets';
import type { Assets } from './assets';

const CELL = 9;
const ADVANCE = 8;
const HEIGHT = 11;

const tints = new Map<string, HTMLCanvasElement>();

/** Copia de la imagen pintada de un color, en caché. */
export function tint(img: CanvasImageSource & { width: number; height: number }, color: string, alpha: number, key: string): HTMLCanvasElement {
  const id = key + color + alpha;
  const hit = tints.get(id);
  if (hit) return hit;
  const o = makeCanvas(img.width, img.height);
  const q = context(o);
  q.drawImage(img, 0, 0);
  q.globalCompositeOperation = 'source-atop';
  q.globalAlpha = alpha;
  q.fillStyle = color;
  q.fillRect(0, 0, o.width, o.height);
  tints.set(id, o);
  return o;
}

export const textWidth = (s: string, z = 1) => [...s].length * ADVANCE * z;

/** Texto con la fuente de píxeles. align: l, c o r. */
export function drawText(
  g: CanvasRenderingContext2D,
  assets: Assets,
  s: string,
  x: number,
  y: number,
  color = '#fff',
  z = 1,
  align: 'l' | 'c' | 'r' = 'l',
): void {
  const f = tint(assets.font, color, 1, 'font');
  x = Math.round(align === 'r' ? x - textWidth(s, z) : align === 'c' ? x - textWidth(s, z) / 2 : x);
  for (const ch of s) {
    const i = assets.fontChars.indexOf(ch);
    if (i >= 0) g.drawImage(f, i * CELL, 0, CELL, HEIGHT, x, y, CELL * z, HEIGHT * z);
    x += ADVANCE * z;
  }
}
