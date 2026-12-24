import { describe, expect, it } from 'vitest';
import { TICK } from '../sim/config';
import { createGame, step } from '../sim/step';
import { arcos, CENTER, put } from '../sim/test-helpers';
import { NpcBrain } from './brain';
import { runNpcMatch } from './headless';

describe('NPC', () => {
  it('10 partidas de solo NPC terminan en menos de 15 minutos simulados, sin que ninguno quede atorado', () => {
    const map = arcos();
    for (let seed = 1; seed <= 10; seed++) {
      const r = runNpcMatch(map, seed);
      const line = `semilla ${seed}: ${r.seconds.toFixed(0)} s, atorado máx ${Math.max(...r.stuck).toFixed(1)} s`;
      expect(r.state.winner, line).not.toBeNull();
      expect(r.seconds, line).toBeLessThan(15 * 60);
      for (const s of r.stuck) expect(s, line).toBeLessThan(3);
      expect(r.state.soldiers.reduce((a, s) => a + s.deaths, 0), line).toBeGreaterThan(0);
    }
  }, 120_000);

  it('una partida de NPC con la misma semilla es repetible', () => {
    const a = runNpcMatch(arcos(), 5, 60);
    const b = runNpcMatch(arcos(), 5, 60);
    expect(JSON.stringify(a.state)).toBe(JSON.stringify(b.state));
  });

  it('apuntan y disparan al soldado visible más cercano, girando como máximo 5 rad/s', () => {
    const s = createGame(arcos(), 1);
    put(s, { x: CENTER.x, y: CENTER.y, angle: Math.PI }, { x: CENTER.x + 150, y: CENTER.y, angle: Math.PI });
    const brain = new NpcBrain(1, 1);
    let fired = false;
    for (let i = 0; i < 120; i++) {
      const before = s.soldiers[1]!.angle;
      const inputs = s.soldiers.map((p) => ({ moveX: 0, moveY: 0, aim: p.angle, fire: false, swap: false, spin: false, melee: false }));
      inputs[1] = brain.think(s, TICK);
      expect(Math.abs(inputs[1].aim - before)).toBeLessThanOrEqual(5 * TICK + 1e-9);
      fired ||= step(s, inputs, TICK).some((e) => e.type === 'fire' && e.id === 1);
    }
    expect(fired).toBe(true);
  });

  it('no modifican el estado', () => {
    const s = createGame(arcos(), 3);
    const brain = new NpcBrain(2, 3);
    const before = JSON.stringify(s);
    for (let i = 0; i < 50; i++) brain.think(s, TICK);
    expect(JSON.stringify(s)).toBe(before);
  });
});
