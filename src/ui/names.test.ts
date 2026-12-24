import { describe, expect, it } from 'vitest';
import { displayName, shortName } from './names';

describe('nombres', () => {
  it('vacío es Player #1 para el jugador y el nombre del NPC para los demás', () => {
    expect(displayName('', 0)).toBe('Player #1');
    expect(displayName('   ', 0)).toBe('Player #1');
    expect(displayName('', 1)).toBe('Halcón');
  });
  it('quita caracteres que la fuente no tiene y conserva acentos', () => {
    expect(displayName('Óscar🎮', 0)).toBe('Óscar');
  });
  it('recorta a 10 en el marcador pequeño', () => {
    expect(shortName('Nube_7')).toBe('Nube_7');
    expect(shortName('Abcdefghijk')).toBe('Abcdefghi.');
  });
});
