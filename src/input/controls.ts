import type { Input, Soldier } from '../sim/types';

const MOVE_KEYS = new Set(['w', 'a', 's', 'd']);

/** Mueve el cursor virtual (mouse capturado) y lo deja dentro de la vista. */
export function moveCursor(
  x: number,
  y: number,
  dx: number,
  dy: number,
  view: { width: number; height: number },
): [number, number] {
  const clamp = (v: number, max: number) => Math.min(max - 1, Math.max(0, v));
  return [clamp(x + dx, view.width), clamp(y + dy, view.height)];
}

/**
 * Teclado y mouse a `Input`. Las acciones (clic, Q, E, Espacio) quedan guardadas hasta el siguiente paso
 * de la simulación, para no perder una pulsación si en un cuadro no corre ningún paso.
 */
export class Controls {
  private held = new Set<string>();
  private fire = false;
  private swap = false;
  private spin = false;
  private melee = false;
  /** Solo durante la partida: fuera de ella no se guardan teclas ni se bloquea nada. */
  enabled = false;
  /** Mouse en píxeles del juego, relativo a la vista. */
  mouseX = 0;
  mouseY = 0;
  /** Se llama cuando el navegador suelta el mouse capturado (Esc, cambio de ventana). */
  onUnlock: () => void = () => {};
  /** Falso si el navegador no tiene Pointer Lock o rechazó el último intento. */
  private lockWorks = 'requestPointerLock' in HTMLCanvasElement.prototype;

  constructor(
    private canvas: HTMLCanvasElement,
    private viewSize: () => { width: number; height: number },
  ) {
    // Los dedos van por la entrada táctil (TouchInput), no por aquí.
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch') this.point(e);
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      this.point(e);
      canvas.focus({ preventScroll: true });
      if (!this.enabled) return;
      // Sin captura, el clic solo vuelve a capturar el mouse y no dispara. Si capturar no funciona
      // (navegador sin Pointer Lock o rechazo), el clic dispara para que se pueda seguir jugando.
      const captureOnly = !this.locked && this.lockWorks;
      this.lock();
      if (!captureOnly && e.button === 0) this.fire = true; // un disparo por clic
    });
    let wasLocked = false;
    document.addEventListener('pointerlockchange', () => {
      const now = this.locked;
      if (now) this.lockWorks = true;
      if (wasLocked && !now) this.onUnlock();
      wasLocked = now;
    });
    document.addEventListener('pointerlockerror', () => (this.lockWorks = false));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.keyDown(e));
    window.addEventListener('keyup', (e) => this.held.delete(e.key.toLowerCase()));
    // Si la ventana pierde el foco se sueltan todas las teclas.
    window.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.releaseAll();
    });
  }

  /** El mouse está capturado en el canvas: no puede salir de la ventana. */
  get locked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  /** Captura el mouse. El navegador puede rechazarlo (p. ej. justo después de Esc): basta otro clic. */
  lock(): void {
    if (this.locked) return;
    try {
      const p = this.canvas.requestPointerLock() as unknown;
      if (p instanceof Promise) p.catch(() => (this.lockWorks = false));
    } catch {
      // Sin Pointer Lock se sigue jugando con el cursor del sistema.
      this.lockWorks = false;
    }
  }

  unlock(): void {
    if (this.locked) document.exitPointerLock();
  }

  releaseAll(): void {
    this.held.clear();
    this.fire = this.swap = this.spin = this.melee = false;
  }

  private point(e: PointerEvent): void {
    const r = this.canvas.getBoundingClientRect();
    const v = this.viewSize();
    if (this.locked) {
      if (e.type !== 'pointermove') return;
      const k = v.width / r.width;
      [this.mouseX, this.mouseY] = moveCursor(this.mouseX, this.mouseY, e.movementX * k, e.movementY * k, v);
      return;
    }
    this.mouseX = ((e.clientX - r.left) / r.width) * v.width;
    this.mouseY = ((e.clientY - r.top) / r.height) * v.height;
  }

  private keyDown(e: KeyboardEvent): void {
    if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLInputElement) return;
    const k = e.key.toLowerCase();
    if (MOVE_KEYS.has(k)) {
      this.held.add(k);
      e.preventDefault();
      return;
    }
    if (e.repeat) {
      if (k === ' ') e.preventDefault();
      return;
    }
    if (k === 'q') this.swap = true;
    else if (k === 'e') this.spin = true;
    else if (k === ' ') {
      this.melee = true;
      e.preventDefault();
    }
  }

  /** Entrada para un paso. `cameraX/Y` convierten el mouse a coordenadas del mundo. */
  take(me: Soldier, cameraX: number, cameraY: number): Input {
    const h = this.held;
    const input: Input = {
      moveX: (h.has('d') ? 1 : 0) - (h.has('a') ? 1 : 0),
      moveY: (h.has('s') ? 1 : 0) - (h.has('w') ? 1 : 0),
      aim: Math.atan2(this.mouseY + cameraY - me.y, this.mouseX + cameraX - me.x),
      fire: this.fire,
      swap: this.swap,
      spin: this.spin,
      melee: this.melee,
    };
    this.fire = this.swap = this.spin = this.melee = false;
    return input;
  }
}
