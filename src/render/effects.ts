import { BLACK, SHIELD_RADIUS as R, SPIN_DURATION, WHITE, type Palette } from '../sim/config';
import { shieldAngle } from '../sim/step';
import type { GameState, SimEvent, Soldier } from '../sim/types';
import { disc } from './draw-utils';

// Efectos de la demo: chispas, explosión, destellos, polvo y temblor de cámara.
// Solo se dibujan: no afectan las reglas, por eso pueden usar Math.random.

const TAU = Math.PI * 2;
const pal = (c: 'white' | 'black') => (c === 'white' ? WHITE : BLACK);
const rnd = Math.random;

/** Duración del tinte rojo al recibir daño. */
export const HURT_TINT = 0.32;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Edad; si es negativa aún no aparece. */
  t: number;
  /** Vida total. */
  l: number;
  /** Freno por cuadro a 60 fps. */
  f: number;
  kind: 'spark' | 'fire' | 'dust' | 'burst';
  z?: number;
  r?: number;
  c?: string[];
  /** Borde de la chispa. */
  o?: string;
}

interface Impact {
  x: number;
  y: number;
  t: number;
  c: 'white' | 'black';
}

export class Effects {
  private parts: Particle[] = [];
  private decals: { x: number; y: number; t: number }[] = [];
  private impacts = new Map<number, Impact>();
  shake = 0;

  clear(): void {
    this.parts = [];
    this.decals = [];
    this.impacts.clear();
    this.shake = 0;
  }

  private spark(x: number, y: number, C: Palette, n: number, v: number): void {
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU;
      const s = v * (0.4 + rnd());
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, l: 0.18 + rnd() * 0.2, z: 2, c: [C.core, C.rim], f: 0.9, kind: 'spark' });
    }
  }

  onEvents(events: SimEvent[], state: GameState): void {
    for (const e of events) {
      switch (e.type) {
        case 'fire':
          this.spark(e.x, e.y, pal(e.color), 5, 60);
          break;
        case 'bounce':
          this.spark(e.x, e.y, { core: '#ffd98a', shade: '', rim: '#ff9a2e' }, 7, 80);
          break;
        case 'block':
          this.spark(e.x, e.y, pal(e.color), 12, 90);
          this.impacts.set(e.id, { x: e.x, y: e.y, t: 0, c: e.color });
          break;
        case 'damage':
          this.spark(e.x, e.y, { core: '#ff5a3c', shade: '', rim: '#8e1f14' }, 9, 70);
          break;
        case 'melee':
          this.shake = Math.max(this.shake, 0.22);
          this.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, t: 0, l: 0.13, f: 1, kind: 'burst' });
          this.spark(e.x, e.y, { core: '#fffbe0', shade: '', rim: '#ffb84a' }, 14, 170);
          break;
        case 'wallHit':
          if (e.speed > 250) {
            this.shake = Math.max(this.shake, 0.15);
            this.spark(e.x, e.y, { core: '#e8d3a6', shade: '', rim: '#9c7a48' }, 12, 120);
          }
          break;
        case 'spin': {
          const p = state.soldiers[e.id];
          if (p) this.spinBurst(p);
          break;
        }
        case 'death': {
          const p = state.soldiers[e.id];
          if (p) this.explode(p);
          break;
        }
        default:
          break;
      }
    }
  }

  private spinBurst(p: Soldier): void {
    for (let i = 0; i < 26; i++) {
      const t = (i / 26) * TAU;
      const C = i % 2 ? WHITE : BLACK;
      this.parts.push({
        x: p.x + Math.cos(t) * (R + 4),
        y: p.y + Math.sin(t) * (R + 4),
        vx: -Math.sin(t) * 170 + Math.cos(t) * 45,
        vy: Math.cos(t) * 170 + Math.sin(t) * 45,
        t: 0,
        l: 0.2 + rnd() * 0.18,
        z: 2,
        c: [C.core, C.rim],
        o: C.rim,
        f: 0.93,
        kind: 'spark',
      });
    }
  }

  /** Explosión al morir: el escudo se rompe en pedazos, fuego y brasas. */
  private explode(p: Soldier): void {
    const sa = shieldAngle(p);
    for (let i = 0; i < 44; i++) {
      const t = (i / 44) * TAU;
      const C = Math.abs(((t + Math.PI) % TAU) - Math.PI) < Math.PI / 2 ? WHITE : BLACK;
      const a = sa + t;
      const s = 90 + rnd() * 170;
      this.parts.push({ x: p.x + Math.cos(a) * R, y: p.y + Math.sin(a) * R, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, l: 0.35 + rnd() * 0.35, z: 4, c: [C.core, C.rim], f: 0.93, o: C.rim, kind: 'spark' });
    }
    this.shake = 0.3;
    this.decals.push({ x: p.x, y: p.y, t: 0 });
    for (let i = 0; i < 46; i++) {
      const a = rnd() * TAU;
      const s = 20 + rnd() * 250;
      this.parts.push({ x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 8, t: -rnd() * 0.14, l: 0.5 + rnd() * 0.5, r: 9 + rnd() * 12, f: 0.9, kind: 'fire' });
    }
    for (let i = 0; i < 22; i++) {
      const a = rnd() * TAU;
      const s = 240 + rnd() * 320;
      this.parts.push({ x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, l: 0.4 + rnd() * 0.4, z: 2, c: ['#ffe08a', '#ff9a2e', '#4a3a33'], f: 0.92, kind: 'spark' });
    }
  }

  /** Avanza los efectos. `speed` < 1 los frena (fin de partida). */
  update(dt: number, state: GameState, speed = 1): void {
    this.shake = Math.max(0, this.shake - dt);
    for (const q of this.parts) {
      q.t += dt * speed;
      if (q.t < 0) continue;
      q.x += q.vx * dt * speed;
      q.y += q.vy * dt * speed;
      const f = Math.pow(q.f, dt * 60);
      q.vx *= f;
      q.vy *= f;
    }
    this.parts = this.parts.filter((q) => q.t < q.l);
    for (const d of this.decals) d.t += dt;
    this.decals = this.decals.filter((d) => d.t < 9);
    for (const [id, m] of this.impacts) if ((m.t += dt) > 0.22) this.impacts.delete(id);
    // polvo detrás de quien sale volando por un golpe
    if (speed === 1)
      for (const p of state.soldiers) {
        if (!p.alive || Math.hypot(p.vx, p.vy) <= 110) continue;
        for (let i = 0; i < 2; i++)
          this.parts.push({ x: p.x + rnd() * 16 - 8, y: p.y + rnd() * 16 - 8, vx: 0, vy: 0, t: 0, l: 0.35 + rnd() * 0.25, r: 2 + rnd() * 4, f: 0.9, kind: 'dust' });
      }
  }

  /** Desplazamiento de cámara por el temblor. */
  shakeOffset(reduced: boolean): [number, number] {
    if (!this.shake || reduced) return [0, 0];
    const k = (7 * this.shake) / 0.3;
    return [Math.round((rnd() - 0.5) * k), Math.round((rnd() - 0.5) * k)];
  }

  /** Manchas en el piso donde alguien murió. */
  drawDecals(g: CanvasRenderingContext2D): void {
    for (const d of this.decals) {
      g.globalAlpha = Math.min(0.6, (9 - d.t) * 0.3);
      for (let i = 0; i < 9; i++) disc(g, d.x + Math.cos(i * 2.4) * i * 2.2, d.y + Math.sin(i * 2.4) * i * 2.2, 9 - i * 0.6, '#2a1d14');
    }
    g.globalAlpha = 1;
  }

  /** Efectos pegados a un soldado: estela del giro, arco del golpe y destello del bloqueo. */
  drawOnSoldier(g: CanvasRenderingContext2D, p: Soldier): void {
    if (p.spinT < SPIN_DURATION + 0.06) {
      const k = 1 - p.spinT / (SPIN_DURATION + 0.06);
      const h = shieldAngle(p);
      for (let q = 0; q < 2; q++)
        for (let i = 0; i < 26; i++) {
          g.globalAlpha = Math.max(0, k * (1 - i / 26));
          g.fillStyle = q ? BLACK.rim : WHITE.rim;
          const a = h + Math.PI / 2 + q * Math.PI - i * 0.05;
          for (const z of [7, 10, 13]) if (i < 26 - z) g.fillRect(Math.round(p.x + Math.cos(a) * (R + z)), Math.round(p.y + Math.sin(a) * (R + z)), 2, 2);
        }
      g.globalAlpha = 1;
    }
    if (p.meleeT > 0.07 && p.meleeT < 0.22) {
      const k = (p.meleeT - 0.07) / 0.15;
      for (let i = 0; i < 34; i++) {
        const q = i / 33;
        if (q > k * 1.8 || q < k * 1.8 - 0.8) continue;
        const a = p.angle - 0.95 + q * 1.9;
        const th = Math.round(Math.sin(q * Math.PI) * 7 * (1 - k) + 2);
        for (let z = 0; z < th; z++) {
          g.fillStyle = z > th - 3 ? '#fffbe0' : '#f0a92c';
          const r = 58 + z * 2;
          g.fillRect(Math.round(p.x + Math.cos(a) * r), Math.round(p.y + Math.sin(a) * r), 3, 3);
        }
      }
    }
    const m = this.impacts.get(p.id);
    if (m) {
      const C = pal(m.c);
      const a = Math.atan2(m.y - p.y, m.x - p.x);
      g.fillStyle = C.rim;
      for (let i = -9; i <= 9; i++) {
        const r = R + 5 + m.t * 36;
        g.fillRect(Math.round(p.x + Math.cos(a + i * 0.05) * r), Math.round(p.y + Math.sin(a + i * 0.05) * r), 2, 2);
      }
      disc(g, m.x, m.y, 8 - m.t * 30, C.rim);
      disc(g, m.x, m.y, 6 - m.t * 30, C.core);
    }
  }

  drawParticles(g: CanvasRenderingContext2D, state: GameState): void {
    for (const q of this.parts) {
      if (q.t < 0) continue;
      const k = q.t / q.l;
      if (q.kind === 'burst') {
        g.fillStyle = '#fffbe0';
        for (let i = 0; i < 8; i++) {
          const a = (i * TAU) / 8 + 0.3;
          const L = (i % 2 ? 16 : 26) * (0.5 + k);
          for (let z = 4; z < L; z += 2) {
            const w = z < L * 0.5 ? 4 : 2;
            g.fillRect(Math.round(q.x + Math.cos(a) * z) - w / 2, Math.round(q.y + Math.sin(a) * z) - w / 2, w, w);
          }
        }
        disc(g, q.x, q.y, 9 * (1 - k), '#ffffff');
      } else if (q.kind === 'fire') {
        const c = ['#fffbe0', '#ffe08a', '#ff9a2e', '#d8481f', '#6b3a28', '#4a3a33'];
        disc(g, q.x, q.y, q.r! * (k < 0.3 ? 0.5 + k * 1.7 : 1.15 - k * 0.75), c[Math.min(5, Math.floor(k * 6))]!);
      } else if (q.kind === 'dust') {
        g.globalAlpha = 0.75 * (1 - k);
        disc(g, q.x, q.y, q.r! * (1 + k), '#7f8798');
        g.globalAlpha = 1;
      } else {
        const z = k > 0.7 ? Math.max(1, q.z! - 1) : q.z!;
        if (q.o) {
          g.fillStyle = q.o;
          g.fillRect(Math.round(q.x) - 1, Math.round(q.y) - 1, z + 2, z + 2);
        }
        const c = q.c!;
        g.fillStyle = c[Math.min(c.length - 1, Math.floor(k * c.length))]!;
        g.fillRect(Math.round(q.x), Math.round(q.y), z, z);
      }
    }
    // destello blanco en el instante de la muerte
    for (const p of state.soldiers) if (!p.alive && p.deadT < 0.07) disc(g, p.x, p.y, 40, '#fffbe0');
  }
}
