import { TOUCH } from '../sim/config';
import type { Point, TouchPad } from './touch';

/**
 * Pantalla en px del escenario. Si el escenario está girado 90° (teléfono vertical), se gira también el dedo:
 * el escenario se dibuja con `translateX(anchoVentana) rotate(90deg)`.
 */
export function toStage(clientX: number, clientY: number, rotated: boolean, windowW: number): Point {
  return rotated ? { x: clientY, y: windowW - clientX } : { x: clientX, y: clientY };
}

/** Conecta los eventos táctiles del navegador con un `TouchPad`. Los toques del mouse no pasan por aquí. */
export class TouchInput {
  /** Solo durante la partida. */
  enabled = false;
  rotated = false;

  constructor(
    canvas: HTMLCanvasElement,
    readonly pad: TouchPad,
  ) {
    const touch = (e: PointerEvent) => e.pointerType === 'touch';
    canvas.addEventListener('pointerdown', (e) => {
      if (!touch(e)) return;
      if (!this.enabled) return;
      e.preventDefault();
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* sin captura: el dedo se sigue igual mientras esté sobre el canvas */
      }
      const what = pad.down(e.pointerId, this.local(e), performance.now() / 1000);
      if (what === 'swap' || what === 'spin' || what === 'melee' || what === 'pause') this.buzz();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (touch(e)) pad.move(e.pointerId, this.local(e));
    });
    const up = (e: PointerEvent) => {
      if (touch(e)) pad.up(e.pointerId);
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('lostpointercapture', up);
    // iOS: sin lupa, sin zoom por doble toque y sin deslizar la página.
    for (const n of ['touchstart', 'touchmove', 'touchend'] as const)
      canvas.addEventListener(n, (e) => e.preventDefault(), { passive: false });
    window.addEventListener('blur', () => pad.releaseAll());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) pad.releaseAll();
    });
  }

  private local(e: PointerEvent): Point {
    return toStage(e.clientX, e.clientY, this.rotated, window.innerWidth);
  }

  private buzz(): void {
    try {
      navigator.vibrate?.(TOUCH.vibrate);
    } catch {
      /* sin vibración */
    }
  }
}
