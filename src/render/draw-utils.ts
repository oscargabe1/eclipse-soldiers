/** Círculo relleno con filas de píxeles (`disc` de la demo). */
export function disc(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color;
  r = Math.max(0.5, r);
  for (let j = -Math.ceil(r); j <= r; j++) {
    const w = Math.sqrt(Math.max(0, r * r - j * j));
    if (w >= 0.5) g.fillRect(Math.round(x - w), Math.round(y + j), Math.round(w * 2), 1);
  }
}

export const hexToRgb = (h: string): [number, number, number] => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
