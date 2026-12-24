import { CAMERA_FOLLOW, EDGE, PIXEL_SCALE, TOUCH, WORLD_H, WORLD_W } from '../sim/config';

export interface View {
  /** Tamaño visible en píxeles del juego. */
  width: number;
  height: number;
  /** Píxeles de pantalla por píxel del juego. */
  scale: number;
}

/** 1 px del juego = 2 px de pantalla; si se vería más que el mapa completo, sube la escala. */
export function fitView(screenW: number, screenH: number): View {
  const scale =
    screenW < 800 ? screenW / 400 : Math.max(PIXEL_SCALE, screenW / (WORLD_W + 2 * EDGE), screenH / (WORLD_H + 2 * EDGE));
  return {
    scale,
    width: Math.min(WORLD_W + 2 * EDGE, Math.ceil(screenW / scale)),
    height: Math.min(WORLD_H + 2 * EDGE, Math.ceil(screenH / scale)),
  };
}

/** Modo táctil: se ven `TOUCH.view` px del juego de alto y a lo ancho lo que quepa, sin pasar del mapa. */
export function fitTouchView(screenW: number, screenH: number): View {
  const scale = Math.max(screenH / TOUCH.view, screenW / (WORLD_W + 2 * EDGE), screenH / (WORLD_H + 2 * EDGE));
  return {
    scale,
    width: Math.min(WORLD_W + 2 * EDGE, Math.ceil(screenW / scale)),
    height: Math.min(WORLD_H + 2 * EDGE, Math.ceil(screenH / scale)),
  };
}

export class Camera {
  x = 0;
  y = 0;

  private target(view: View, px: number, py: number): [number, number] {
    return [
      Math.max(-EDGE, Math.min(WORLD_W + EDGE - view.width, px - view.width / 2)),
      Math.max(-EDGE, Math.min(WORLD_H + EDGE - view.height, py - view.height / 2)),
    ];
  }

  snap(view: View, px: number, py: number): void {
    [this.x, this.y] = this.target(view, px, py);
  }

  /** Sigue al jugador con suavidad; puede asomarse 100 px fuera del área jugable. */
  follow(view: View, px: number, py: number, dt: number): void {
    const [tx, ty] = this.target(view, px, py);
    const k = 1 - Math.exp(-CAMERA_FOLLOW * dt);
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k;
  }
}
