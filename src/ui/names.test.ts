import { describe, expect, it } from 'vitest';
import { displayName, shortName } from './names';

describe('nombres', () => {
  it('vacío es Player #n según el lugar', () => {
    expect(displayName('', 0)).toBe('Player #1');
    expect(displayName('   ', 0)).toBe('Player #1');
    expect(displayName('', 1)).toBe('Player #2');
  });
  it('quita caracteres que la fuente no tiene y conserva acentos', () => {
    expect(displayName('Óscar🎮', 0)).toBe('Óscar');
  });
  it('recorta a 10 en el marcador pequeño', () => {
    expect(shortName('Charlie')).toBe('Charlie');
    expect(shortName('Abcdefghijk')).toBe('Abcdefghi.');
  });
});
