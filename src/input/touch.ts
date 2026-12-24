import { EPS, TICK, TOUCH } from '../sim/config';
import { isFlying } from '../sim/step';
import type { Input, Soldier } from '../sim/types';
import { BUTTONS, scoreZone, touchLayout, type ButtonId, type TouchLayout } from './touch-layout';

/** Un dedo sobre una palanca. Posiciones en px de CSS del escenario. */
export interface Stick {
  id: number;
  /** Centro: fijo en la derecha, donde cayó el dedo en la izquierda. */
  cx: number;
  cy: number;
  x: number;
  y: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Lo que se tocó con un dedo nuevo. */
export type Touched = ButtonId | 'board' | 'left' | 'right' | null;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const dist = (p: Point, c: Point) => Math.hypot(p.x - c.x, p.y - c.y);

/**
 * Palancas y botones táctiles a `Input`, sin DOM: recibe dedos por `pointerId` en px de CSS del escenario
 * horizontal. El disparo continuo son pulsos de `fire` cada `TOUCH.fireEvery` segundos creados aquí.
 */
export class TouchPad {
  layout: TouchLayout = touchLayout(844, 390);
  /** Px de pantalla por px del juego, para la zona del marcador. */
  scale = 1;
  left: Stick | null = null;
  right: Stick | null = null;
  /** Dedos sobre botones. */
  readonly pressed = new Map<number, ButtonId>();
  /** Último toque de cada botón, en segundos del reloj de `down`. */
  readonly hitAt: Partial<Record<ButtonId, number>> = {};
  /** Tabla completa abierta por un toque en el marcador. */
  board = false;
  /** Botones que no son acciones de la simulación (pausa). */
  onButton: (id: ButtonId) => void = () => {};
  private queued = { swap: false, spin: false, melee: false };
  /** Tiempo desde el último pulso de disparo. */
  private sinceShot = Infinity;

  setLayout(layout: TouchLayout, scale: number): void {
    this.layout = layout;
    this.scale = scale;
  }

  /** Un dedo nuevo. `now` en segundos. Devuelve qué tomó. */
  down(id: number, p: Point, now: number): Touched {
    if (this.board) {
      this.board = false;
      return 'board';
    }
    const L = this.layout;
    // 1) botones, con zona extra; si dos se enciman gana el más cercano
    let best: ButtonId | null = null;
    let bestD = Infinity;
    for (const b of BUTTONS) {
      const c = L.buttons[b];
      const d = dist(p, c);
      if (d <= c.r + TOUCH.hitButton && d < bestD) {
        best = b;
        bestD = d;
      }
    }
    if (best) {
      this.pressed.set(id, best);
      this.hitAt[best] = now;
      if (best === 'pause') this.onButton(best);
      else this.queued[best] = true;
      return best;
    }
    // 2) marcador pequeño: abre la tabla completa
    const z = scoreZone(L, this.scale);
    if (p.x < z.w && p.y < z.h) {
      this.board = true;
      return 'board';
    }
    // 3) palanca derecha: fija, la dirección se mide desde su centro
    if (!this.right && dist(p, L.right) <= L.right.r + TOUCH.hitRightStick) {
      this.right = { id, cx: L.right.x, cy: L.right.y, x: p.x, y: p.y };
      return 'right';
    }
    // 4) palanca izquierda: flotante, nace donde cae el dedo
    if (!this.left && p.x < L.width * TOUCH.moveZoneRight && p.y > L.height * TOUCH.moveZoneTop) {
      const r = L.left.r;
      this.left = {
        id,
        cx: clamp(p.x, L.inset.left + r, L.width * TOUCH.moveZoneRight),
        cy: Math.min(p.y, L.height - L.inset.bottom - r),
        x: p.x,
        y: p.y,
      };
      return 'left';
    }
    return null;
  }

  move(id: number, p: Point): void {
    for (const s of [this.left, this.right])
      if (s && s.id === id) {
        s.x = p.x;
        s.y = p.y;
      }
  }

  /** Dedo levantado o cancelado: suelta lo que tenía. */
  up(id: number): void {
    this.pressed.delete(id);
    if (this.left?.id === id) this.left = null;
    if (this.right?.id === id) this.right = null;
  }

  /** Suelta todo: pausa, pérdida de foco, cambio de pantalla. */
  releaseAll(): void {
    this.left = this.right = null;
    this.pressed.clear();
    this.queued = { swap: false, spin: false, melee: false };
    this.board = false;
  }

  /** Movimiento normalizado (0, 0 dentro de la zona muerta). */
  moveVector(): [number, number] {
    const s = this.left;
    if (!s) return [0, 0];
    const dx = s.x - s.cx;
    const dy = s.y - s.cy;
    const d = Math.hypot(dx, dy);
    return d > this.layout.left.r * TOUCH.deadMove ? [dx / d, dy / d] : [0, 0];
  }

  /** Ángulo de la palanca derecha, o null si no hay dedo o está en la zona muerta. */
  aimAngle(): number | null {
    const s = this.right;
    if (!s) return null;
    const dx = s.x - s.cx;
    const dy = s.y - s.cy;
    return Math.hypot(dx, dy) > this.layout.right.r * TOUCH.deadAim ? Math.atan2(dy, dx) : null;
  }

  /** Entrada para un paso de la simulación. Al soltar, el soldado conserva su dirección. */
  take(me: Soldier, dt = TICK): Input {
    const [moveX, moveY] = this.moveVector();
    const aim = this.aimAngle();
    this.sinceShot += dt;
    let fire = false;
    if (aim !== null && me.alive && !isFlying(me) && this.sinceShot >= TOUCH.fireEvery - EPS) {
      fire = true;
      this.sinceShot = 0;
    }
    const input: Input = { moveX, moveY, aim: aim ?? me.angle, fire, ...this.queued };
    this.queued = { swap: false, spin: false, melee: false };
    return input;
  }
}
