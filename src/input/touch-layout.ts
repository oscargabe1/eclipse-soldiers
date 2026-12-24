import { TOUCH } from '../sim/config';

/** Posiciones de los controles táctiles, en px de CSS dentro del escenario horizontal. */

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Ring {
  x: number;
  y: number;
  r: number;
}

export type ButtonId = 'swap' | 'spin' | 'melee' | 'pause';
export const BUTTONS: readonly ButtonId[] = ['swap', 'spin', 'melee', 'pause'];

export interface TouchLayout {
  width: number;
  height: number;
  inset: Insets;
  /** Escala de las medidas. */
  s: number;
  /** Lugar de reposo de la palanca izquierda. */
  left: Ring;
  right: Ring;
  buttons: Record<ButtonId, Ring>;
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Punto a `r` del centro con ángulo en grados: 0 es a la derecha y 90 es arriba. */
export function polar(c: { x: number; y: number }, deg: number, r: number): { x: number; y: number } {
  const a = (deg * Math.PI) / 180;
  return { x: c.x + Math.cos(a) * r, y: c.y - Math.sin(a) * r };
}

export function touchLayout(width: number, height: number, inset: Insets = NO_INSETS): TouchLayout {
  const s = clamp(height / TOUCH.baseHeight, TOUCH.scaleMin, TOUCH.scaleMax);
  const r = TOUCH.stickRadius * s;
  const m = TOUCH.margin * s;
  const o = TOUCH.orbit * s;
  const y = height - inset.bottom - m - r;
  const left = { x: inset.left + m + r, y, r };
  const right = { x: width - inset.right - m - r, y, r };
  const b = TOUCH.buttons;
  const at = (k: keyof typeof b) => ({ ...polar(right, b[k].angle, o), r: b[k].radius * s });
  return {
    width,
    height,
    inset,
    s,
    left,
    right,
    buttons: {
      swap: at('swap'),
      spin: at('spin'),
      melee: at('melee'),
      pause: { x: width - inset.right - m - 8, y: inset.top + 30, r: TOUCH.pauseRadius },
    },
  };
}

/** Marcador pequeño en modo táctil: esquina en px del juego, dentro del área segura. */
export function scoreCorner(l: TouchLayout, scale: number): { x: number; y: number } {
  return { x: Math.round((l.inset.left + 14) / scale), y: Math.round((l.inset.top + 12) / scale) };
}

/** Zona que abre la tabla completa, en px de CSS: el marcador pequeño con un poco de margen. */
export function scoreZone(l: TouchLayout, scale: number): { w: number; h: number } {
  const c = scoreCorner(l, scale);
  return { w: (c.x + 130) * scale, h: (c.y + 68) * scale };
}

/** Rifle y vida en modo táctil: a la izquierda del botón de pausa, en px del juego. */
export function lifeCorner(l: TouchLayout, scale: number): { x: number; y: number } {
  const p = l.buttons.pause;
  return { x: Math.round((p.x - p.r - 12) / scale) - 78, y: Math.round((l.inset.top + 12) / scale) };
}
