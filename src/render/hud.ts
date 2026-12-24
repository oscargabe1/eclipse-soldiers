import { BLACK, HEAL_TIME, LIFE, RESPAWN_TIME, SPIN_COOLDOWN, SWAP_COOLDOWN, WHITE } from '../sim/config';
import type { Soldier } from '../sim/types';
import type { Assets } from './assets';
import { drawText, textWidth } from './font';
import type { View } from './camera';

const pal = (s: Soldier) => (s.ammo === 'white' ? WHITE : BLACK);

/** HUD arriba a la derecha: rifle del color de la munición, recargas de Q y E y las 5 barras de vida. */
export class Hud {
  /** Tiempo que queda marcado en rojo un intento antes de tiempo. */
  denySwap = 0;
  denySpin = 0;

  deny(action: 'swap' | 'spin'): void {
    if (action === 'swap') this.denySwap = 0.25;
    else this.denySpin = 0.25;
  }

  update(dt: number): void {
    this.denySwap = Math.max(0, this.denySwap - dt);
    this.denySpin = Math.max(0, this.denySpin - dt);
  }

  draw(g: CanvasRenderingContext2D, assets: Assets, view: View, me: Soldier): void {
    const HX = view.width - 86;
    this.rifle(g, assets, HX, 10, me);
    const bars: [string, number, number][] = [
      ['Q', me.swapT / SWAP_COOLDOWN, this.denySwap],
      ['E', me.spinT / SPIN_COOLDOWN, this.denySpin],
    ];
    bars.forEach(([c, v, no], i) => {
      const k = Math.min(1, v);
      const x = HX + 4;
      const y = 46 + i * 16;
      g.fillStyle = '#14110f';
      g.fillRect(x - 2, y - 2, 72, 14);
      drawText(g, assets, c, x + 1, y, k < 1 ? '#a8977c' : '#fff');
      g.fillStyle = '#4a3d2f';
      g.fillRect(x + 12, y + 2, 54, 6);
      g.fillStyle = no ? BLACK.rim : k < 1 ? '#a8977c' : '#f0a92c';
      g.fillRect(x + 12, y + 2, Math.round(54 * k), 6);
    });
    g.fillStyle = '#14110f';
    g.fillRect(HX + 2, 76, 72, 14);
    drawText(g, assets, '+', HX + 5, 78, '#ff7a5c');
    for (let i = 0; i < LIFE; i++) {
      g.fillStyle = i < me.hp ? '#ff7a5c' : '#4a3d2f';
      g.fillRect(HX + 16 + i * 11, 80, 10, 6);
      // la siguiente barra se va llenando mientras se recupera
      if (i === me.hp && me.alive) {
        g.fillStyle = '#a8604c';
        g.fillRect(HX + 16 + i * 11, 80, Math.floor((10 * me.heal) / HEAL_TIME), 6);
      }
    }
    if (!me.alive) {
      const t = 'REAPARECES EN ' + Math.max(1, Math.ceil(RESPAWN_TIME - me.deadT));
      g.fillStyle = '#14110f';
      g.fillRect(Math.round(view.width / 2 - textWidth(t) / 2 - 8), view.height - 46, textWidth(t) + 16, 19);
      drawText(g, assets, t, view.width / 2, view.height - 42, '#fff', 1, 'c');
    }
  }

  /** Rifle en pixel art; se aplasta un instante al cambiar munición. */
  rifle(g: CanvasRenderingContext2D, assets: Assets, x: number, y: number, me: Soldier): void {
    const C = pal(me);
    const colors: Record<string, string> = { b: C.core, s: C.shade, r: C.rim };
    const swapT = me.swapT;
    const sq = swapT < 0.18 ? Math.abs(Math.cos((swapT / 0.18) * Math.PI)) : 1;
    const h = assets.rifle.length;
    assets.rifle.forEach((row, j) => {
      const yy = Math.round(y + (h / 2 + (j - h / 2) * sq));
      const hh = Math.max(1, Math.round(y + (h / 2 + (j + 1 - h / 2) * sq)) - yy);
      for (let i = 0; i < row.length; ) {
        const k = row[i]!;
        let n = i;
        while (row[n] === k) n++;
        if (k !== '.') {
          g.fillStyle = swapT < 0.07 ? '#fff' : (colors[k] ?? C.rim);
          g.fillRect(x + i, yy, n - i, hh);
        }
        i = n;
      }
    });
  }
}
