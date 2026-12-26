import { describe, expect, it } from 'vitest';
import { newSessionId, normalizeRoomId, SESSION_ALPHABET } from './id';

describe('id de sesión', () => {
  it('tiene 4 caracteres sin I, L, O ni U', () => {
    for (let i = 0; i < 200; i++) expect(newSessionId()).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}$/);
  });

  it('usa los 32 símbolos y casi no se repite', () => {
    const seen = new Set<string>();
    const ids = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const id = newSessionId();
      ids.add(id);
      for (const c of id) seen.add(c);
    }
    expect(ids.size).toBeGreaterThan(490);
    expect(seen.size).toBe(SESSION_ALPHABET.length);
  });

  it('normaliza lo que escribe la persona', () => {
    expect(normalizeRoomId('7kq2')).toBe('7KQ2');
    expect(normalizeRoomId(' 7k-q2 ')).toBe('7KQ2');
    expect(normalizeRoomId('oil2')).toBe('0112');
    expect(normalizeRoomId('7KQ')).toBeNull();
    expect(normalizeRoomId('7KQ2X')).toBeNull();
    expect(normalizeRoomId('UUUU')).toBeNull();
  });
});
