import { BLACK, WHITE } from '../sim/config';

/** Rayos del eclipse alrededor de un escudo (`rays` de la demo). */
export function rays(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, k: number, z = 1): void {
  for (let i = 0; i < 150; i++) {
    const b = (i / 150) * Math.PI * 2;
    const l = (10 + 22 * Math.abs(Math.sin(i * 2.7 + k * 0.7)) + 14 * Math.abs(Math.sin(i * 0.9 - k * 0.4))) * z;
    g.fillStyle = Math.cos(b - a) > 0 ? WHITE.rim : BLACK.rim;
    for (let j = 0; j < l; j += 4) {
      g.globalAlpha = (1 - j / l) * 0.55;
      g.fillRect(Math.round(x + Math.cos(b) * (r + j)), Math.round(y + Math.sin(b) * (r + j)), 3, 3);
    }
  }
  g.globalAlpha = 1;
}

export const ease = (k: number) => {
  k = Math.max(0, Math.min(1, k));
  return k * k * (3 - 2 * k);
};
