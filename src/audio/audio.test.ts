import { describe, expect, it } from 'vitest';
import { isSong, naturalOrder } from './playlist';
import { soundFor, spatial } from './sfx';

describe('música', () => {
  it('ordena con orden natural: 2 antes que 10', () => {
    expect(naturalOrder(['/s/10 b.mp3', '/s/2 a.mp3', '/s/1 c.mp3'])).toEqual(['/s/1 c.mp3', '/s/2 a.mp3', '/s/10 b.mp3']);
  });
  it('acepta extensiones en mayúsculas', () => {
    expect(isSong('/x/A.MP3')).toBe(true);
    expect(isSong('/x/a.flac')).toBe(true);
    expect(isSong('/x/a.txt')).toBe(false);
  });
});

describe('sonidos', () => {
  it('cada evento suena con su archivo', () => {
    expect(soundFor({ type: 'fire', id: 0, color: 'black', x: 0, y: 0 })).toBe('disparo-negro');
    expect(soundFor({ type: 'block', id: 0, color: 'white', x: 0, y: 0 })).toBe('absorcion-blanca');
    expect(soundFor({ type: 'damage', id: 0, by: 1, melee: false, x: 0, y: 0 })).toBe('dano');
    expect(soundFor({ type: 'melee', id: 0, target: 1, x: 0, y: 0 })).toBe('golpe');
    expect(soundFor({ type: 'denied', id: 0, action: 'swap' })).toBeNull();
    expect(soundFor({ type: 'swap', id: 0, color: 'black' })).toBe('cambio-municion');
    expect(soundFor({ type: 'spin', id: 0 })).toBe('giro-escudo');
  });
  it('se apaga a 750 px y se inclina hacia donde viene', () => {
    expect(spatial(0, 0, 0, 0).volume).toBe(1);
    expect(spatial(750, 0, 0, 0).volume).toBe(0);
    expect(spatial(300, 0, 0, 0).pan).toBeGreaterThan(0);
    expect(spatial(-900, 0, 0, 0).pan).toBe(-0.8);
  });
});
