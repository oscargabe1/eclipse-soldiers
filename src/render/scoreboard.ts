import { PLAYER_SLOTS } from '../sim/config';
import type { GameState, Soldier } from '../sim/types';
import { shortName } from '../ui/names';
import type { Assets } from './assets';
import type { View } from './camera';
import { hexToRgb } from './draw-utils';
import { drawText } from './font';

const color = (s: Soldier) => PLAYER_SLOTS[s.id]?.color ?? '#fff';
export const byHill = (state: GameState) => [...state.soldiers].sort((a, b) => b.hill - a.hill || a.id - b.id);

/** Marcador pequeño: arriba a la izquierda, a la altura del rifle, 60% de opacidad. Nombre y puntos (segundos en la colina). */
export function drawSmallScore(
  g: CanvasRenderingContext2D,
  assets: Assets,
  state: GameState,
  names: readonly string[],
  playerId: number,
  x = 12,
  top = 10,
): void {
  byHill(state).forEach((p, i) => {
    const w = 124;
    const y = top + i * 16;
    const on = state.inside.includes(p.id);
    g.globalAlpha = 0.6;
    g.fillStyle = '#14110f';
    g.fillRect(x, y, w, 15);
    g.globalAlpha = on && (state.inside.length === 1 || state.time % 0.6 < 0.3) ? 1 : 0.75;
    g.fillStyle = color(p);
    g.fillRect(x, y, on ? 5 : 3, 15);
    g.globalAlpha = 0.95;
    drawText(g, assets, shortName(names[p.id] ?? ''), x + 9, y + 2, p.id === playerId ? '#fff' : '#e2d3b4');
    drawText(g, assets, String(Math.floor(p.hill)), x + w - 4, y + 2, '#fff', 1, 'r');
  });
  g.globalAlpha = 1;
}

/** Marcador de Tab: tabla con jugador, puntos, bajas y muertes. */
export function drawBoard(
  g: CanvasRenderingContext2D,
  assets: Assets,
  view: View,
  state: GameState,
  names: readonly string[],
  playerId: number,
  hint = 'SUELTA TAB PARA CERRAR',
): void {
  const w = 380;
  const n = state.soldiers.length;
  const x = Math.round(view.width / 2 - w / 2);
  const y = Math.round(view.height / 2 - (n * 18 + 40) / 2);
  const cx = [x + 248, x + 304, x + w - 10] as const;
  g.fillStyle = 'rgba(18,14,11,.55)';
  g.fillRect(0, 0, view.width, view.height);
  g.fillStyle = '#14110f';
  g.fillRect(x - 3, y - 3, w + 6, n * 18 + 46);
  g.fillStyle = '#f0a92c';
  g.fillRect(x - 1, y - 1, w + 2, 20);
  drawText(g, assets, 'JUGADOR', x + 30, y + 4, '#14110f');
  drawText(g, assets, 'PUNTOS', cx[0], y + 4, '#14110f', 1, 'r');
  drawText(g, assets, 'BAJAS', cx[1], y + 4, '#14110f', 1, 'r');
  drawText(g, assets, 'MUERTES', cx[2], y + 4, '#14110f', 1, 'r');
  let yy = y + 22;
  byHill(state).forEach((p, i) => {
    const c = color(p);
    g.fillStyle = `rgb(${hexToRgb(c)
      .map((v) => Math.round(v * 0.36))
      .join()})`;
    g.fillRect(x, yy, w, 17);
    g.fillStyle = c;
    g.fillRect(x, yy, 20, 17);
    drawText(g, assets, String(i + 1), x + 10, yy + 3, '#14110f', 1, 'c');
    drawText(g, assets, names[p.id] ?? '', x + 40, yy + 3, '#fff');
    if (p.id === playerId) {
      g.fillStyle = '#fff';
      g.fillRect(x + 27, yy + 6, 5, 5);
    }
    drawText(g, assets, String(Math.floor(p.hill)), cx[0], yy + 3, '#fff', 1, 'r');
    drawText(g, assets, String(p.kills), cx[1], yy + 3, '#fff', 1, 'r');
    drawText(g, assets, String(p.deaths), cx[2], yy + 3, '#fff', 1, 'r');
    yy += 18;
  });
  drawText(g, assets, hint, x + w / 2, yy + 5, '#cdbfa6', 1, 'c');
}
