import { describe, expect, it } from 'vitest';
import { GOAL, LIFE, PUSH_DISTANCE, TICK } from './config';
import { random } from './rng';
import { createGame, step } from './step';
import { addBullet, arcos, CENTER, game, idle, put, run, settle } from './test-helpers';
import type { Input } from './types';

const LEFT = Math.PI;

/** Tirador en 0 a la izquierda, blanco en 1 a la derecha, 200 px entre ellos. */
function duel(targetAngle: number) {
  const s = game();
  put(s, { x: CENTER.x - 100, y: CENTER.y, angle: 0 }, { x: CENTER.x + 100, y: CENTER.y, angle: targetAngle });
  return s;
}

function shootWith(s: ReturnType<typeof game>, color: 'white' | 'black') {
  s.soldiers[0]!.ammo = color;
  const events = run(s, 1, [{ fire: true, aim: 0 }]);
  return [...events, ...settle(s)];
}

describe('escudo', () => {
  it('la mitad blanca detiene balas blancas y deja pasar las negras', () => {
    const s = duel(LEFT); // el blanco mira al tirador: su mitad blanca queda enfrente
    expect(shootWith(s, 'white').some((e) => e.type === 'block')).toBe(true);
    expect(s.soldiers[1]!.hp).toBe(LIFE);
    expect(shootWith(s, 'black').some((e) => e.type === 'damage')).toBe(true);
    expect(s.soldiers[1]!.hp).toBe(LIFE - 1);
  });

  it('la mitad negra detiene balas negras y deja pasar las blancas', () => {
    const s = duel(0); // de espaldas: su mitad negra queda hacia el tirador
    expect(shootWith(s, 'black').some((e) => e.type === 'block')).toBe(true);
    expect(s.soldiers[1]!.hp).toBe(LIFE);
    expect(shootWith(s, 'white').some((e) => e.type === 'damage')).toBe(true);
    expect(s.soldiers[1]!.hp).toBe(LIFE - 1);
  });

  it('con el giro, el mismo disparo da el resultado contrario', () => {
    const s = duel(LEFT);
    run(s, 1, [{}, { spin: true, aim: LEFT }]);
    run(s, 30); // termina la animación del giro
    expect(s.soldiers[1]!.flipped).toBe(true);
    expect(shootWith(s, 'white').some((e) => e.type === 'damage')).toBe(true);
    expect(shootWith(s, 'black').some((e) => e.type === 'block')).toBe(true);
  });
});

describe('vida', () => {
  it('5 impactos matan a un soldado con la vida completa; 4 no', () => {
    const s = duel(LEFT);
    for (let i = 0; i < 4; i++) shootWith(s, 'black');
    expect(s.soldiers[1]!.alive).toBe(true);
    expect(s.soldiers[1]!.hp).toBe(1);
    const events = shootWith(s, 'black');
    expect(s.soldiers[1]!.alive).toBe(false);
    expect(events.some((e) => e.type === 'death' && e.id === 1 && e.by === 0)).toBe(true);
    expect(s.soldiers[0]!.kills).toBe(1);
    expect(s.soldiers[1]!.deaths).toBe(1);
  });

  it('con 2 de vida llega a 3 a los 3 s y a 5 a los 9 s, y no pasa de 5', () => {
    const s = game();
    put(s);
    const p = s.soldiers[0]!;
    p.hp = 2;
    run(s, 179);
    expect(p.hp).toBe(2);
    run(s, 1);
    expect(p.hp).toBe(3);
    run(s, 359);
    expect(p.hp).toBe(4);
    run(s, 1);
    expect(p.hp).toBe(5);
    run(s, 600);
    expect(p.hp).toBe(5);
  });

  it('recibir daño no reinicia el reloj de recuperación', () => {
    const s = duel(LEFT);
    const t = s.soldiers[1]!;
    t.hp = 3;
    run(s, 120); // 2 s de recuperación
    shootWith(s, 'black'); // ~0.25 s más, recibe un impacto
    expect(t.hp).toBe(2);
    const passed = s.tick;
    run(s, 180 - passed + 1);
    expect(t.hp).toBe(3);
  });
});

describe('reaparición', () => {
  it('se reaparece a los 3 s, con todo listo y conservando la munición', () => {
    const s = game();
    put(s, { x: CENTER.x, y: CENTER.y }, { x: CENTER.x + 200, y: CENTER.y });
    const p = s.soldiers[0]!;
    p.hp = 1;
    p.ammo = 'black';
    p.flipped = true;
    addBullet(s, p.x - 10, p.y, 0, 'white', 1);
    run(s, 1);
    expect(p.alive).toBe(false);
    run(s, 179);
    expect(p.alive).toBe(false);
    const events = run(s, 1);
    expect(p.alive).toBe(true);
    expect(events.some((e) => e.type === 'respawn' && e.id === 0)).toBe(true);
    expect(p.hp).toBe(LIFE);
    expect(p.flipped).toBe(false);
    expect(p.ammo).toBe('black');
    expect(s.map.spawns.some((q) => q.x === p.x && q.y === p.y)).toBe(true);
  });

  it('en muchas muertes salen los 8 puntos', () => {
    const s = game(arcos(), 7);
    put(s, { x: CENTER.x, y: CENTER.y }, { x: CENTER.x - 40, y: CENTER.y }, { x: CENTER.x + 40, y: CENTER.y }, { x: CENTER.x, y: CENTER.y + 40 });
    const p = s.soldiers[0]!;
    const seen = new Set<string>();
    for (let i = 0; i < 80; i++) {
      p.hp = 1;
      addBullet(s, p.x - 10, p.y, 0, 'white', 1);
      run(s, 1);
      expect(p.alive).toBe(false);
      run(s, 180);
      expect(p.alive).toBe(true);
      seen.add(`${p.x},${p.y}`);
    }
    expect(seen.size).toBe(8);
  });

  it('se prefieren los puntos sin un soldado vivo cerca', () => {
    const s = game(arcos(), 3);
    const sp = s.map.spawns;
    // los otros 3 ocupan 3 puntos: nunca debe reaparecer en ellos
    put(s, CENTER, sp[0]!, sp[1]!, sp[2]!);
    const p = s.soldiers[0]!;
    for (let i = 0; i < 30; i++) {
      p.hp = 1;
      addBullet(s, p.x - 10, p.y, 0, 'white', 1);
      run(s, 1);
      run(s, 180);
      expect([sp[0], sp[1], sp[2]].some((q) => q!.x === p.x && q!.y === p.y)).toBe(false);
      // vuelve al centro para la siguiente muerte
      p.x = CENTER.x;
      p.y = CENTER.y;
    }
  });

  it('al empezar los 4 soldados salen de puntos distintos', () => {
    for (let seed = 1; seed < 30; seed++) {
      const s = createGame(arcos(), seed);
      const keys = new Set(s.soldiers.map((p) => `${p.x},${p.y}`));
      expect(keys.size).toBe(4);
    }
  });
});

describe('balas', () => {
  it('rebotan en la orilla del mapa', () => {
    const s = game();
    put(s, { x: 77, y: 480, angle: LEFT });
    const events = run(s, 1, [{ fire: true, aim: LEFT }]);
    const b = s.bullets[0]!;
    expect(b.dx).toBeLessThan(0);
    events.push(...run(s, 30));
    expect(events.some((e) => e.type === 'bounce')).toBe(true);
    expect(s.bullets[0]?.dx ?? 1).toBeGreaterThan(0);
  });

  it('rebotan 2 veces y desaparecen en el tercer choque', () => {
    const s = game();
    put(s, { x: 100, y: 100 }, { x: 200, y: 100 }, { x: 300, y: 100 }, { x: 400, y: 100 });
    addBullet(s, CENTER.x, CENTER.y, 0, 'white', 0);
    const events = settle(s);
    const bounces = events.filter((e) => e.type === 'bounce');
    expect(bounces).toHaveLength(3);
    expect(bounces.map((e) => e.type === 'bounce' && e.final)).toEqual([false, false, true]);
    expect(s.bullets).toHaveLength(0);
  });

  it('disparar pegado a un muro no daña a quien dispara', () => {
    const map = arcos();
    for (const color of ['white', 'black'] as const) {
      for (const [i, w] of map.boxes.entries()) {
        const s = createGame(map, 1);
        // pegado a la cara ancha de la barrera, mirando hacia ella
        const nx = -w.s;
        const ny = w.c;
        const x = w.x + nx * (w.halfV + 15);
        const y = w.y + ny * (w.halfV + 15);
        if (x < 30 || y < 30 || x > map.width - 30 || y > map.height - 30) continue;
        put(s, { x, y, angle: Math.atan2(-ny, -nx) });
        s.soldiers[0]!.ammo = color;
        const events = run(s, 1, [{ fire: true, aim: Math.atan2(-ny, -nx) }]);
        // solo el primer rebote: después puede pegar en otro obstáculo y volver, y eso sí daña
        events.push(...run(s, 12));
        const self = events.filter((e) => e.type === 'damage' && e.id === 0);
        expect(self, `barrera ${i}, ${color}`).toHaveLength(0);
      }
    }
  });

  it('las propias balas sí dañan después de rebotar y salir del escudo', () => {
    const s = game();
    put(s, { x: 300, y: 480, angle: LEFT });
    s.soldiers[0]!.ammo = 'black'; // atraviesa la mitad blanca de enfrente
    const events = run(s, 1, [{ fire: true, aim: LEFT }]);
    events.push(...settle(s));
    expect(events.some((e) => e.type === 'damage' && e.id === 0 && e.by === 0)).toBe(true);
  });

  it('no se dispara más rápido que 0.15 s', () => {
    const s = game();
    put(s, { x: CENTER.x, y: CENTER.y });
    let shots = 0;
    for (let i = 0; i < 60; i++) {
      const inputs = idle(s);
      inputs[0]!.fire = true;
      shots += step(s, inputs, TICK).filter((e) => e.type === 'fire').length;
    }
    expect(shots).toBe(7); // ticks 0, 9, 18, ... 54
  });
});

describe('golpe', () => {
  it('quita 1 de vida, atraviesa el escudo y empuja unos 160 px', () => {
    const s = game();
    put(s, { x: 500, y: 480, angle: 0 }, { x: 560, y: 480, angle: LEFT });
    const events = run(s, 1, [{ melee: true, aim: 0 }]);
    events.push(...run(s, 180));
    const t = s.soldiers[1]!;
    expect(events.some((e) => e.type === 'melee')).toBe(true);
    expect(t.hp).toBe(LIFE - 1);
    expect(t.x - 560).toBeGreaterThan(PUSH_DISTANCE - 6);
    expect(t.x - 560).toBeLessThan(PUSH_DISTANCE + 2);
    expect(Math.abs(t.y - 480)).toBeLessThan(0.01);
  });

  it('conecta a los 0.10 s', () => {
    const s = game();
    put(s, { x: 500, y: 480, angle: 0 }, { x: 560, y: 480 });
    run(s, 1, [{ melee: true, aim: 0 }]);
    run(s, 5); // 5/60 s
    expect(s.soldiers[1]!.hp).toBe(LIFE);
    run(s, 1);
    expect(s.soldiers[1]!.hp).toBe(LIFE - 1);
  });

  it('no alcanza fuera de 88 px ni detrás', () => {
    const s = game();
    put(s, { x: 500, y: 480, angle: 0 }, { x: 590, y: 480 }, { x: 440, y: 480 });
    run(s, 1, [{ melee: true, aim: 0 }]);
    run(s, 30);
    expect(s.soldiers[1]!.hp).toBe(LIFE);
    expect(s.soldiers[2]!.hp).toBe(LIFE);
  });

  it('no atraviesa barreras', () => {
    const map = arcos();
    const s = createGame(map, 1);
    const w = map.boxes[0]!;
    const nx = -w.s;
    const ny = w.c;
    const d = w.halfV + 16;
    const a = { x: w.x + nx * d, y: w.y + ny * d };
    const b = { x: w.x - nx * d, y: w.y - ny * d };
    const aim = Math.atan2(b.y - a.y, b.x - a.x);
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(88);
    put(s, { ...a, angle: aim }, { ...b, angle: 0 });
    run(s, 1, [{ melee: true, aim }]);
    run(s, 60);
    expect(s.soldiers[1]!.hp).toBe(LIFE);
    expect(Math.hypot(s.soldiers[1]!.x - b.x, s.soldiers[1]!.y - b.y)).toBeLessThan(1);
  });

  it('el empujado rebota contra un obstáculo conservando 35% sin daño extra', () => {
    const map = arcos();
    const s = createGame(map, 1);
    const w = map.boxes[0]!;
    const nx = -w.s;
    const ny = w.c;
    // el blanco pegado a la barrera, el atacante del otro lado empujándolo hacia ella
    const b = { x: w.x + nx * (w.halfV + 40), y: w.y + ny * (w.halfV + 40) };
    const a = { x: b.x + nx * 60, y: b.y + ny * 60 };
    const aim = Math.atan2(b.y - a.y, b.x - a.x);
    put(s, { ...a, angle: aim }, b);
    const events = run(s, 1, [{ melee: true, aim }]);
    events.push(...run(s, 120));
    expect(events.some((e) => e.type === 'wallHit' && e.id === 1)).toBe(true);
    expect(s.soldiers[1]!.hp).toBe(LIFE - 1);
  });
});

describe('recargas', () => {
  it('Q no responde antes de 1.5 s', () => {
    const s = game();
    put(s, CENTER);
    const p = s.soldiers[0]!;
    run(s, 1, [{ swap: true }]);
    expect(p.ammo).toBe('black');
    run(s, 88);
    const denied = run(s, 1, [{ swap: true }]); // 1.483 s
    expect(p.ammo).toBe('black');
    expect(denied.some((e) => e.type === 'denied' && e.action === 'swap')).toBe(true);
    run(s, 1, [{ swap: true }]); // 1.5 s
    expect(p.ammo).toBe('white');
  });

  it('E no responde antes de 3 s', () => {
    const s = game();
    put(s, CENTER);
    const p = s.soldiers[0]!;
    run(s, 1, [{ spin: true }]);
    expect(p.flipped).toBe(true);
    run(s, 178);
    run(s, 1, [{ spin: true }]); // 2.983 s
    expect(p.flipped).toBe(true);
    run(s, 1, [{ spin: true }]); // 3 s
    expect(p.flipped).toBe(false);
  });
});

describe('movimiento', () => {
  it('la diagonal no es más rápida', () => {
    const a = game();
    const b = game();
    put(a, CENTER);
    put(b, CENTER);
    for (let i = 0; i < 30; i++) {
      const ia = idle(a);
      ia[0]!.moveX = 1;
      step(a, ia, TICK);
      const ib = idle(b);
      ib[0]!.moveX = 1;
      ib[0]!.moveY = 1;
      step(b, ib, TICK);
    }
    const da = Math.hypot(a.soldiers[0]!.x - CENTER.x, a.soldiers[0]!.y - CENTER.y);
    const db = Math.hypot(b.soldiers[0]!.x - CENTER.x, b.soldiers[0]!.y - CENTER.y);
    expect(da).toBeCloseTo(95 * 0.5, 5);
    expect(db).toBeCloseTo(da, 5);
  });

  it('los soldados no se enciman y no atraviesan obstáculos', () => {
    const map = arcos();
    const s = createGame(map, 1);
    put(s, CENTER, { x: CENTER.x + 10, y: CENTER.y });
    run(s, 1);
    const [p, q] = s.soldiers;
    expect(Math.hypot(p!.x - q!.x, p!.y - q!.y)).toBeGreaterThanOrEqual(36 - 1e-9);
    // camina contra una barrera mucho tiempo
    const w = map.boxes[0]!;
    put(s, { x: w.x - w.s * 60, y: w.y + w.c * 60 });
    for (let i = 0; i < 120; i++) {
      const inputs = idle(s);
      inputs[0]!.moveX = w.s;
      inputs[0]!.moveY = -w.c;
      step(s, inputs, TICK);
    }
    const me = s.soldiers[0]!;
    const dx = me.x - w.x;
    const dy = me.y - w.y;
    const v = -dx * w.s + dy * w.c;
    expect(Math.abs(v)).toBeGreaterThanOrEqual(w.halfV + 14 - 1e-6);
  });
});

describe('colina y victoria', () => {
  it('un soldado solo en la colina durante 1 s suma 1 s; con dos adentro nadie suma', () => {
    const s = game();
    put(s, CENTER);
    run(s, 60);
    expect(s.soldiers[0]!.hill).toBeCloseTo(1, 6);
    put(s, CENTER, { x: CENTER.x + 50, y: CENTER.y });
    run(s, 60);
    expect(s.soldiers[0]!.hill).toBeCloseTo(1, 6);
    expect(s.soldiers[1]!.hill).toBe(0);
  });

  it('al llegar a 60 s la partida termina y el tiempo deja de avanzar', () => {
    const s = game();
    put(s, CENTER);
    s.soldiers[0]!.hill = GOAL - 0.5;
    const events = run(s, 40);
    expect(s.winner).toBe(0);
    expect(events.some((e) => e.type === 'victory' && e.id === 0)).toBe(true);
    expect(s.soldiers[0]!.hill).toBe(GOAL);
    const t = s.time;
    run(s, 60);
    expect(s.time).toBe(t);
    expect(s.soldiers[0]!.hill).toBe(GOAL);
  });
});

describe('determinismo', () => {
  it('con la misma semilla y los mismos Input, dos simulaciones terminan idénticas', () => {
    let damage = 0;
    const play = () => {
      const s = createGame(arcos(), 42);
      const dice = createGame(arcos(), 99); // solo para generar entradas al azar repetibles
      for (let i = 0; i < 3000; i++) {
        const inputs: Input[] = s.soldiers.map(() => ({
          moveX: Math.round(random(dice) * 2 - 1),
          moveY: Math.round(random(dice) * 2 - 1),
          aim: random(dice) * Math.PI * 2,
          fire: random(dice) < 0.2,
          swap: random(dice) < 0.02,
          spin: random(dice) < 0.01,
          melee: random(dice) < 0.03,
        }));
        damage += step(s, inputs, TICK).filter((e) => e.type === 'damage').length;
      }
      return s;
    };
    const a = play();
    const b = play();
    expect(damage).toBeGreaterThan(0);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
