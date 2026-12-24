import { describe, expect, it } from 'vitest';
import { newSessionId, SESSION_ALPHABET } from './id';

describe('id de sesión', () => {
  it('tiene 24 caracteres en 6 grupos de 4, sin I, L, O ni U', () => {
    for (let i = 0; i < 200; i++) {
      const id = newSessionId();
      expect(id).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){5}$/);
      expect(id).not.toMatch(/[ILOU]/);
    }
  });

  it('usa los 32 símbolos y no se repite', () => {
    const seen = new Set<string>();
    const ids = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const id = newSessionId();
      ids.add(id);
      for (const c of id.replace(/-/g, '')) seen.add(c);
    }
    expect(ids.size).toBe(500);
    expect(seen.size).toBe(SESSION_ALPHABET.length);
  });
});
