import { lifeCorner, scoreCorner, type ButtonId, type Ring } from '../input/touch-layout';
import type { TouchPad } from '../input/touch';
import { overlapsObstacle } from '../sim/collision';
import {
  BLACK,
  HEAL_TIME,
  LIFE,
  MELEE_COOLDOWN,
  RESPAWN_TIME,
  SPIN_COOLDOWN,
  SWAP_COOLDOWN,
  TOUCH,
  WHITE,
} from '../sim/config';
import { muzzle } from '../sim/step';
import type { GameMap, GameState, Soldier } from '../sim/types';
import { context, makeCanvas } from './assets';
import type { Assets } from './assets';
import type { View } from './camera';
import { disc } from './draw-utils';
import { drawText, textWidth } from './font';
import type { Hud } from './hud';
import { drawBoard, drawSmallScore } from './scoreboard';

/** Controles táctiles en el mismo canvas y con los mismos píxeles del juego (`movil.js` de la referencia). */

const TAU = Math.PI * 2;
const INK = '#14110f';
const CREAM = '#f6ead2';
const AMB = '#f0a92c';
const DIM = '#8d7f68';
const pal = (s: Soldier) => (s.ammo === 'white' ? WHITE : BLACK);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

type G = CanvasRenderingContext2D;

/** Anillo de `w` px de grueso, centrado en (c, c). */
function hoop(g: G, c: number, r: number, w: number, col: string): void {
  g.fillStyle = col;
  const q = Math.ceil(r);
  for (let y = -q; y <= q; y++)
    for (let x = -q; x <= q; x++) {
      const d = Math.hypot(x + 0.5, y + 0.5);
      if (d <= r && d > r - w) g.fillRect(c + x, c + y, 1, 1);
    }
}

function arrow(g: G, c: number, r: number, a: number, col: string, n = 5): void {
  g.fillStyle = col;
  for (let i = 0; i < n; i++)
    for (let j = -i; j <= i; j++) {
      const u = r - i;
      g.fillRect(Math.floor(c + Math.cos(a) * u - Math.sin(a) * j), Math.floor(c + Math.sin(a) * u + Math.cos(a) * j), 1, 1);
    }
}

function tri(g: G, x: number, y: number, a: number, col: string, n: number): void {
  g.fillStyle = col;
  for (let i = 0; i < n; i++)
    for (let j = -i; j <= i; j++)
      g.fillRect(
        Math.round(x - Math.cos(a) * (i - n / 2) - Math.sin(a) * j),
        Math.round(y - Math.sin(a) * (i - n / 2) + Math.cos(a) * j),
        1,
        1,
      );
}

/** Bala blanca (cápsula) o negra (rombo), en diagonal. */
function bullet(g: G, white: boolean, x: number, y: number, k: number): void {
  if (white) {
    for (const [r, c] of [
      [5.4 * k, WHITE.rim],
      [3.4 * k, WHITE.core],
    ] as const)
      for (let i = -5 * k; i <= 5 * k; i++) disc(g, x + i * 0.7, y - i * 0.7, r, c);
    return;
  }
  for (const [m, n, c] of [
    [13 * k, 8 * k, BLACK.rim],
    [9 * k, 4.6 * k, BLACK.core],
  ] as const) {
    g.fillStyle = c;
    for (let v = -20; v <= 20; v++)
      for (let u = -20; u <= 20; u++) {
        const a = (Math.abs(u - v) * 0.707) / m;
        const b = (Math.abs(u + v) * 0.707) / n;
        if (a + b < 1) g.fillRect(Math.round(x) + u, Math.round(y) + v, 1, 1);
      }
  }
}

const icons: Record<ButtonId, (g: G, c: number, r: number, me: Soldier, rifle: string[]) => void> = {
  // las dos balas: la activa grande y al frente, la otra atrás
  swap(g, c, r, me) {
    const k = r / 24;
    const w = me.ammo === 'white';
    bullet(g, !w, c + r * 0.34, c + r * 0.34, k * 0.72);
    bullet(g, w, c - r * 0.17, c - r * 0.15, k * 1.05);
  },
  // el escudo como está ahora (arriba es el frente) y dos flechas de giro
  spin(g, c, r, me) {
    const q = r * 0.66;
    const th = Math.max(4, r * 0.2);
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        const d = Math.hypot(x, y);
        if (d > q || d < q - th || Math.abs(y) < r * 0.2) continue;
        const C = y < 0 !== me.flipped ? WHITE : BLACK;
        g.fillStyle = d > q - 1.2 || d < q - th + 1.2 ? C.rim : C.core;
        g.fillRect(Math.round(c + x), Math.round(c + y), 1, 1);
      }
    const n = Math.max(4, Math.round(r * 0.24));
    const z = q - th / 2;
    tri(g, c + z, c, Math.PI / 2, CREAM, n);
    tri(g, c - z, c, -Math.PI / 2, CREAM, n);
  },
  // el rifle pega con la culata
  melee(g, c, r, _me, rifle) {
    const z = (r * 1.5) / 76;
    const a = -0.62;
    const co = Math.cos(a);
    const si = Math.sin(a);
    const ox = c + r * 0.12;
    const oy = c - r * 0.05;
    const bx = c - r * 0.44;
    const by = c + r * 0.36;
    for (let i = 0; i < 8; i++) {
      const t = (i * TAU) / 8 + 0.2;
      const L = r * (i % 2 ? 0.36 : 0.56);
      g.fillStyle = i % 2 ? AMB : '#fffbe0';
      for (let d = 2; d < L; d++) {
        const w = d < L * 0.5 ? 3 : 2;
        g.fillRect(Math.round(bx + Math.cos(t) * d - w / 2), Math.round(by + Math.sin(t) * d - w / 2), w, w);
      }
    }
    g.fillStyle = CREAM;
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        const u = Math.floor((x * co + y * si) / z + 38);
        const v = Math.floor((-x * si + y * co) / z + 15);
        const k = rifle[v]?.[u];
        if (k && k !== '.') g.fillRect(Math.round(ox + x), Math.round(oy + y), 1, 1);
      }
  },
  pause(g, c, r) {
    g.fillStyle = CREAM;
    const h = Math.round(r * 0.8);
    const w = Math.max(3, Math.round(r * 0.26));
    g.fillRect(Math.round(c - w * 1.5), Math.round(c - h / 2), w, h);
    g.fillRect(Math.round(c + w * 0.5), Math.round(c - h / 2), w, h);
  },
};

export class TouchHud {
  /** Cada control ya dibujado, por estado y tamaño. Se vacía si cambia la escala. */
  private cache = new Map<string, HTMLCanvasElement>();
  private cacheScale = 0;

  private made(key: string, n: number, f: (g: G, c: number) => void): HTMLCanvasElement {
    let o = this.cache.get(key);
    if (o) return o;
    o = makeCanvas(n, n);
    f(context(o), n / 2);
    this.cache.set(key, o);
    return o;
  }

  private put(g: G, s: HTMLCanvasElement, x: number, y: number, a: number): void {
    g.globalAlpha = a;
    g.drawImage(s, Math.round(x - s.width / 2), Math.round(y - s.height / 2));
    g.globalAlpha = 1;
  }

  /** Línea de puntos desde el rifle mientras se apunta, hasta la primera barrera. En coordenadas del mundo. */
  aimLine(g: G, pad: TouchPad, me: Soldier, map: GameMap): void {
    const aim = pad.aimAngle();
    if (aim === null || !me.alive) return;
    const [x, y] = muzzle(me);
    const c = Math.cos(me.angle);
    const s = Math.sin(me.angle);
    g.fillStyle = me.ammo === 'white' ? '#d6f0ff' : BLACK.rim;
    for (let d = 14; d < TOUCH.aimLine; d += 11) {
      const qx = x + c * d;
      const qy = y + s * d;
      if (qx < 0 || qy < 0 || qx > map.width || qy > map.height || overlapsObstacle(map, qx, qy, 1)) break;
      g.globalAlpha = 0.6 * (1 - d / (TOUCH.aimLine + 30));
      g.fillRect(Math.round(qx) - 1, Math.round(qy) - 1, 3, 3);
    }
    g.globalAlpha = 1;
  }

  /** HUD táctil en coordenadas de la vista. */
  draw(
    g: G,
    assets: Assets,
    view: View,
    pad: TouchPad,
    hud: Hud,
    state: GameState,
    names: readonly string[],
    playerId: number,
    now: number,
  ): void {
    if (this.cacheScale !== view.scale) {
      this.cache.clear();
      this.cacheScale = view.scale;
    }
    const me = state.soldiers[playerId]!;
    if (pad.board) {
      drawBoard(g, assets, view, state, names, playerId, 'TOCA PARA CERRAR');
      return;
    }
    const sc = scoreCorner(pad.layout, view.scale);
    drawSmallScore(g, assets, state, names, playerId, sc.x, sc.y);
    this.life(g, assets, view, pad, hud, me);
    if (!me.alive) {
      const t = 'REAPARECES EN ' + Math.max(1, Math.ceil(RESPAWN_TIME - me.deadT));
      const y = Math.round(view.height * 0.3);
      g.fillStyle = INK;
      g.fillRect(Math.round(view.width / 2 - textWidth(t) / 2 - 8), y, textWidth(t) + 16, 19);
      drawText(g, assets, t, view.width / 2, y + 4, '#fff', 1, 'c');
    }
    this.stick(g, view, pad, me, false);
    this.stick(g, view, pad, me, true);
    for (const id of ['swap', 'spin', 'melee', 'pause'] as const) this.button(g, assets, view, pad, hud, me, id, now);
  }

  private life(g: G, assets: Assets, view: View, pad: TouchPad, hud: Hud, me: Soldier): void {
    const { x, y } = lifeCorner(pad.layout, view.scale);
    hud.rifle(g, assets, x, y, me);
    const w = 76;
    const h = 11;
    const yy = y + 33;
    g.globalAlpha = 0.85;
    g.fillStyle = INK;
    g.fillRect(x, yy, w, h);
    g.globalAlpha = 1;
    for (let i = 0; i < LIFE; i++) {
      const a = x + 2 + i * 15;
      g.fillStyle = i < me.hp ? '#ff7a5c' : '#4a3d2f';
      g.fillRect(a, yy + 2, 13, h - 4);
      if (i === me.hp && me.alive) {
        g.fillStyle = '#a8604c';
        g.fillRect(a, yy + 2, Math.floor((13 * me.heal) / HEAL_TIME), h - 4);
      }
    }
  }

  private button(g: G, assets: Assets, view: View, pad: TouchPad, hud: Hud, me: Soldier, id: ButtonId, now: number): void {
    const Z = view.scale;
    const b: Ring = pad.layout.buttons[id];
    const r = Math.round(b.r / Z);
    const x = b.x / Z;
    const y = b.y / Z;
    const hot = [...pad.pressed.values()].includes(id) || now - (pad.hitAt[id] ?? -1e4) < 0.11;
    const k =
      id === 'swap' ? me.swapT / SWAP_COOLDOWN : id === 'spin' ? me.spinT / SPIN_COOLDOWN : id === 'melee' ? me.meleeT / MELEE_COOLDOWN : 1;
    const no = (id === 'swap' && hud.denySwap > 0) || (id === 'spin' && hud.denySpin > 0);
    const ready = k >= 1;
    const st = id === 'swap' ? me.ammo : id === 'spin' ? String(me.flipped) : '';
    const s = this.made(`b${id}${r}${st}${hot ? 1 : 0}`, r * 2 + 4, (q, c) => {
      disc(q, c, c, r, hot ? '#5a3d12' : INK);
      hoop(q, c, r, 2, hot ? AMB : '#6e6250');
      icons[id](q, c, r, me, assets.rifle);
    });
    const al = id === 'pause' ? 0.8 : hot ? 1 : Math.min(1, TOUCH.opacity + 0.2);
    this.put(g, s, x, y, ready || hot ? al : al * 0.6);
    if (id === 'pause') return;
    // recarga: el borde se completa en el sentido del reloj; rojo si se tocó antes de tiempo
    g.globalAlpha = no ? 1 : al;
    g.fillStyle = no ? BLACK.rim : ready ? CREAM : AMB;
    const n = Math.ceil(r * 4);
    const e = no ? 1 : clamp(k, 0, 1);
    for (let i = 0; i < n * e; i++) {
      const a = -Math.PI / 2 + (i / n) * TAU;
      g.fillRect(Math.round(x + Math.cos(a) * (r - 1)) - 1, Math.round(y + Math.sin(a) * (r - 1)) - 1, 2, 2);
    }
    g.globalAlpha = 1;
  }

  private stick(g: G, view: View, pad: TouchPad, me: Soldier, right: boolean): void {
    const Z = view.scale;
    const L = pad.layout;
    const s = right ? pad.right : pad.left;
    const rest = right ? L.right : L.left;
    const cx = s ? s.cx : rest.x;
    const cy = s ? s.cy : rest.y;
    const r = Math.round(rest.r / Z);
    const x = cx / Z;
    const y = cy / Z;
    const C = right ? pal(me) : { core: CREAM, shade: '#a8977c', rim: INK };
    const dead = right ? TOUCH.deadAim : TOUCH.deadMove;
    const ammo = right ? me.ammo : '';
    const base = this.made(`base${right}${r}${ammo}`, r * 2 + 6, (q, c) => {
      q.globalAlpha = 0.55;
      disc(q, c, c, r, INK);
      q.globalAlpha = 1;
      hoop(q, c, r + 1, 2, right ? C.rim : CREAM);
      if (right) hoop(q, c, Math.round(r * dead), 1, DIM);
      for (let i = 0; i < 4; i++) arrow(q, c, r - 6, (i * Math.PI) / 2, right ? C.rim : CREAM, 5);
    });
    this.put(g, base, x, y, Math.min(1, TOUCH.opacity * (s ? 1.35 : 1)));
    let kx = 0;
    let ky = 0;
    if (s) {
      const dx = s.x - cx;
      const dy = s.y - cy;
      const d = Math.hypot(dx, dy) || 1;
      const m = Math.min(d, rest.r * 0.72);
      kx = (dx / d) * m;
      ky = (dy / d) * m;
    }
    const aim = right ? pad.aimAngle() : null;
    if (aim !== null) {
      g.fillStyle = C.rim;
      for (let i = -13; i <= 13; i++)
        for (let z = 0; z < 4; z++)
          g.fillRect(Math.round(x + Math.cos(aim + i * 0.036) * (r + 1 - z)), Math.round(y + Math.sin(aim + i * 0.036) * (r + 1 - z)), 2, 2);
    }
    const kr = Math.round((TOUCH.knobRadius * L.s) / Z);
    const knob = this.made(`knob${right}${kr}${ammo}`, kr * 2 + 4, (q, c) => {
      if (right) {
        disc(q, c, c, kr, C.rim);
        disc(q, c, c, kr - 2, C.core);
        q.fillStyle = me.ammo === 'white' ? '#2b4a63' : '#ff8a70';
        q.fillRect(c - 1, c - kr * 0.55, 2, kr * 1.1);
        q.fillRect(c - kr * 0.55, c - 1, kr * 1.1, 2);
        disc(q, c, c, 3, C.core);
      } else {
        disc(q, c, c, kr, INK);
        disc(q, c, c, kr - 2, C.shade);
        disc(q, c - 1, c - 2, kr - 4, C.core);
      }
    });
    this.put(g, knob, x + kx / Z, y + ky / Z, Math.min(1, TOUCH.opacity + (s ? 0.45 : 0.2)));
  }
}
