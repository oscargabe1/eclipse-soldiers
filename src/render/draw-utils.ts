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

/** Mira del mouse capturado: cruz de 11 px con hueco al centro y contorno oscuro. */
export function crosshair(g: CanvasRenderingContext2D, x: number, y: number): void {
  x = Math.floor(x);
  y = Math.floor(y);
  const arms: [number, number, number, number][] = [
    [x - 5, y, 3, 1],
    [x + 3, y, 3, 1],
    [x, y - 5, 1, 3],
    [x, y + 3, 1, 3],
  ];
  g.fillStyle = '#1e1814';
  for (const [ax, ay, w, h] of arms) g.fillRect(ax - 1, ay - 1, w + 2, h + 2);
  g.fillRect(x - 1, y - 1, 3, 3);
  g.fillStyle = '#f6ead2';
  for (const [ax, ay, w, h] of arms) g.fillRect(ax, ay, w, h);
  g.fillRect(x, y, 1, 1);
}
