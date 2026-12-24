import { describe, expect, it } from 'vitest';
import { TICK, TOUCH } from '../sim/config';
import { step } from '../sim/step';
import { CENTER, game, idle, put } from '../sim/test-helpers';
import type { GameState, SimEvent } from '../sim/types';
import { TouchPad } from './touch';
import { toStage } from './touch-dom';
import { BUTTONS, lifeCorner, scoreCorner, touchLayout, type Insets, type Ring } from './touch-layout';

/** Tamaños de docs/MOVIL.md con el área segura típica de cada uno en horizontal. */
const SIZES: [number, number, Insets][] = [
  [568, 320, { top: 0, right: 0, bottom: 0, left: 0 }],
  [667, 331, { top: 0, right: 0, bottom: 0, left: 0 }],
  [844, 390, { top: 0, right: 47, bottom: 21, left: 47 }],
  [932, 430, { top: 0, right: 59, bottom: 21, left: 59 }],
  [1180, 820, { top: 24, right: 0, bottom: 20, left: 0 }],
];
/** Px de pantalla por px del juego para cada tamaño, como `fitTouchView`. */
const scaleFor = (h: number) => h / TOUCH.view;

function setup(w = 844, h = 390) {
  const pad = new TouchPad();
  const L = touchLayout(w, h);
  pad.setLayout(L, scaleFor(h));
  const state = game();
  put(state, { x: CENTER.x, y: CENTER.y, angle: 0 });
  return { pad, L, state };
}

/** Corre `n` pasos con la entrada táctil del jugador 0. */
function play(state: GameState, pad: TouchPad, n: number): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < n; i++) {
    const inputs = idle(state);
    inputs[0] = pad.take(state.soldiers[0]!);
    all.push(...step(state, inputs, TICK));
  }
  return all;
}

const shots = (ev: SimEvent[]) => ev.filter((e) => e.type === 'fire' && e.id === 0).length;
/** Punto sobre la palanca derecha empujado en un ángulo (radianes de pantalla). */
const push = (c: Ring, a: number, k = 0.8) => ({ x: c.x + Math.cos(a) * c.r * k, y: c.y + Math.sin(a) * c.r * k });

describe('palancas y botones táctiles', () => {
  it('mueve con un dedo y dispara con otro al mismo tiempo', () => {
    const { pad, L, state } = setup();
    expect(pad.down(1, { x: 150, y: 300 }, 0)).toBe('left');
    pad.move(1, { x: 150, y: 260 }); // arriba
    expect(pad.down(2, push(L.right, Math.PI / 2), 0)).toBe('right'); // apunta hacia abajo
    const y0 = state.soldiers[0]!.y;
    const ev = play(state, pad, 30);
    const me = state.soldiers[0]!;
    expect(me.y).toBeLessThan(y0 - 30);
    expect(me.angle).toBeCloseTo(Math.PI / 2, 5);
    expect(shots(ev)).toBe(2);
  });

  it('tocar munición no interrumpe el movimiento', () => {
    const { pad, L, state } = setup();
    pad.down(1, { x: 150, y: 300 }, 0);
    pad.move(1, { x: 200, y: 300 });
    expect(pad.down(2, L.buttons.swap, 0)).toBe('swap');
    const input = pad.take(state.soldiers[0]!);
    expect(input).toMatchObject({ moveX: 1, moveY: 0, swap: true });
    pad.up(2);
    expect(pad.take(state.soldiers[0]!)).toMatchObject({ moveX: 1, swap: false });
  });

  it('soltar la palanca derecha detiene los disparos y conserva la dirección', () => {
    const { pad, L, state } = setup();
    pad.down(2, push(L.right, -2), 0);
    expect(shots(play(state, pad, 60))).toBeGreaterThan(0);
    pad.up(2);
    const ev = play(state, pad, 120);
    expect(shots(ev)).toBe(0);
    expect(state.soldiers[0]!.angle).toBeCloseTo(-2, 5);
  });

  it('dentro de la zona muerta no dispara ni gira', () => {
    const { pad, L, state } = setup();
    pad.down(2, push(L.right, 1, TOUCH.deadAim * 0.8), 0);
    const ev = play(state, pad, 60);
    expect(shots(ev)).toBe(0);
    expect(state.soldiers[0]!.angle).toBe(0);
  });

  it('con la palanca sostenida 10 s salen entre 38 y 41 disparos', () => {
    const { pad, L, state } = setup();
    pad.down(2, push(L.right, 0.3), 0);
    const n = shots(play(state, pad, 600));
    expect(n).toBeGreaterThanOrEqual(38);
    expect(n).toBeLessThanOrEqual(41);
  });

  it('munición y escudo respetan 1.5 s y 3 s', () => {
    const { pad, L, state } = setup();
    const at: Record<string, number[]> = { swap: [], spin: [], denied: [] };
    for (let i = 0; i < 6.5 * 60; i++) {
      // un toque a cada botón en cada paso
      pad.down(10 + i * 2, L.buttons.swap, i * TICK);
      pad.down(11 + i * 2, L.buttons.spin, i * TICK);
      const inputs = idle(state);
      inputs[0] = pad.take(state.soldiers[0]!);
      for (const e of step(state, inputs, TICK)) if (e.type in at) at[e.type]!.push(i);
      pad.up(10 + i * 2);
      pad.up(11 + i * 2);
    }
    const gaps = (a: number[]) => a.slice(1).map((v, i) => (v - a[i]!) * TICK);
    expect(at.swap!.length).toBe(5);
    for (const g of gaps(at.swap!)) expect(g).toBeCloseTo(1.5, 5);
    expect(at.spin!.length).toBe(3);
    for (const g of gaps(at.spin!)) expect(g).toBeCloseTo(3, 5);
    expect(at.denied!.length).toBeGreaterThan(0);
  });

  it('golpe y pausa actúan al tocar; pausa no llega a la simulación', () => {
    const { pad, L, state } = setup();
    const called: string[] = [];
    pad.onButton = (id) => called.push(id);
    expect(pad.down(1, L.buttons.melee, 0)).toBe('melee');
    expect(pad.take(state.soldiers[0]!).melee).toBe(true);
    expect(pad.down(2, L.buttons.pause, 0)).toBe('pause');
    expect(called).toEqual(['pause']);
  });

  it('pointercancel y la pausa sueltan las palancas', () => {
    const { pad, L, state } = setup();
    pad.down(1, { x: 150, y: 300 }, 0);
    pad.move(1, { x: 220, y: 300 });
    pad.down(2, push(L.right, 1), 0);
    pad.up(1); // pointercancel del dedo izquierdo
    expect(pad.left).toBeNull();
    expect(pad.take(state.soldiers[0]!).moveX).toBe(0);
    pad.releaseAll(); // pausa, pérdida de foco, cambio de pantalla
    expect(pad.right).toBeNull();
    const input = pad.take(state.soldiers[0]!);
    expect(input).toMatchObject({ moveX: 0, moveY: 0, fire: false });
  });

  it('un dedo que empezó en una palanca es de ella aunque pase sobre un botón', () => {
    const { pad, L } = setup();
    pad.down(2, push(L.right, 0), 0);
    pad.move(2, L.buttons.swap);
    expect(pad.right?.id).toBe(2);
    expect(pad.pressed.size).toBe(0);
    expect(pad.aimAngle()).not.toBeNull();
  });

  it('los botones ganan a las palancas y gana el botón más cercano', () => {
    const { pad, L } = setup();
    // el escudo está dentro de la zona extra de la palanca derecha
    expect(pad.down(1, L.buttons.spin, 0)).toBe('spin');
    const a = L.buttons.swap;
    const b = L.buttons.spin;
    const nearSwap = { x: a.x + (b.x - a.x) * 0.45, y: a.y + (b.y - a.y) * 0.45 };
    expect(pad.down(2, nearSwap, 0)).toBe('swap');
  });

  it('la palanca izquierda nace donde cae el dedo, solo en su zona', () => {
    const { pad } = setup();
    expect(pad.down(1, { x: 844 * 0.5, y: 300 }, 0)).toBeNull();
    expect(pad.down(1, { x: 300, y: 390 * 0.2 }, 0)).toBeNull();
    expect(pad.down(1, { x: 200, y: 250 }, 0)).toBe('left');
    expect(pad.left).toMatchObject({ cx: 200, cy: 250 });
    // dentro de la zona muerta no se mueve
    pad.move(1, { x: 205, y: 250 });
    expect(pad.moveVector()).toEqual([0, 0]);
    // fuera, siempre a velocidad normal
    pad.move(1, { x: 200 + 20, y: 250 + 20 });
    const [mx, my] = pad.moveVector();
    expect(Math.hypot(mx, my)).toBeCloseTo(1, 9);
  });

  it('tocar el marcador abre la tabla y otro toque la cierra', () => {
    const { pad } = setup();
    expect(pad.down(1, { x: 30, y: 20 }, 0)).toBe('board');
    expect(pad.board).toBe(true);
    expect(pad.down(2, { x: 600, y: 200 }, 0)).toBe('board');
    expect(pad.board).toBe(false);
  });

  it('con el teléfono en vertical los toques caen donde deben', () => {
    // Ventana vertical de 390 x 844: el escenario se gira y mide 844 x 390.
    const vw = 390;
    const { pad, L } = setup(844, 390);
    // Un punto del escenario (x, y) se ve en la pantalla en (vw - y, x).
    const screenOf = (p: { x: number; y: number }) => ({ cx: vw - p.y, cy: p.x });
    for (const id of BUTTONS) {
      const s = screenOf(L.buttons[id]);
      const p = toStage(s.cx, s.cy, true, vw);
      expect(p.x).toBeCloseTo(L.buttons[id].x, 9);
      expect(p.y).toBeCloseTo(L.buttons[id].y, 9);
    }
    const s = screenOf(push(L.right, 0));
    expect(pad.down(1, toStage(s.cx, s.cy, true, vw), 0)).toBe('right');
    expect(pad.aimAngle()).toBeCloseTo(0, 9);
    // Sin girar, la pantalla es el escenario.
    expect(toStage(100, 50, false, 844)).toEqual({ x: 100, y: 50 });
  });
});

describe('acomodo en pantalla', () => {
  type Rect = { name: string; x0: number; y0: number; x1: number; y1: number };
  const rectOf = (name: string, c: Ring): Rect => ({ name, x0: c.x - c.r, y0: c.y - c.r, x1: c.x + c.r, y1: c.y + c.r });
  const overlap = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

  for (const [w, h, inset] of SIZES)
    it(`${w}x${h}: ningún control se encima con otro ni sale del área segura`, () => {
      const L = touchLayout(w, h, inset);
      const z = scaleFor(h);
      const rings: [string, Ring][] = [
        ['palanca izquierda', L.left],
        ['palanca derecha', L.right],
        ...BUTTONS.map((b) => [b, L.buttons[b]] as [string, Ring]),
      ];
      // círculos: sin encimarse
      for (let i = 0; i < rings.length; i++)
        for (let j = i + 1; j < rings.length; j++) {
          const [na, a] = rings[i]!;
          const [nb, b] = rings[j]!;
          expect(Math.hypot(a.x - b.x, a.y - b.y), `${na} y ${nb}`).toBeGreaterThanOrEqual(a.r + b.r);
        }
      // marcador pequeño (124 x 63 px del juego) y rifle con vida (76 x 44), en px de CSS
      const sc = scoreCorner(L, z);
      const lc = lifeCorner(L, z);
      const rects: Rect[] = [
        ...rings.map(([n, c]) => rectOf(n, c)),
        { name: 'marcador', x0: sc.x * z, y0: sc.y * z, x1: (sc.x + 124) * z, y1: (sc.y + 63) * z },
        { name: 'vida', x0: lc.x * z, y0: lc.y * z, x1: (lc.x + 76) * z, y1: (lc.y + 44) * z },
      ];
      for (const r of rects) {
        expect(r.x0, `${r.name} izquierda`).toBeGreaterThanOrEqual(inset.left);
        expect(r.y0, `${r.name} arriba`).toBeGreaterThanOrEqual(inset.top);
        expect(r.x1, `${r.name} derecha`).toBeLessThanOrEqual(w - inset.right);
        expect(r.y1, `${r.name} abajo`).toBeLessThanOrEqual(h - inset.bottom);
      }
      const hud = rects.filter((r) => r.name === 'marcador' || r.name === 'vida' || r.name === 'pause');
      for (let i = 0; i < hud.length; i++)
        for (let j = i + 1; j < hud.length; j++)
          expect(overlap(hud[i]!, hud[j]!), `${hud[i]!.name} y ${hud[j]!.name}`).toBe(false);
      // el HUD de arriba no baja hasta los controles de abajo
      const low = rects.filter((r) => !['marcador', 'vida', 'pause'].includes(r.name));
      for (const a of hud) for (const b of low) expect(overlap(a, b), `${a.name} y ${b.name}`).toBe(false);
    });
});
