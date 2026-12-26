import { describe, expect, it } from 'vitest';
import { NPC_NAMES } from './config';
import { pickNpcNames } from './names';

describe('nombres de NPC', () => {
  it('elige nombres distintos de la lista', () => {
    let k = 0;
    for (let t = 0; t < 50; t++) {
      const got = pickNpcNames(4, (n) => (k = (k * 7 + 3) % 97) % n);
      expect(new Set(got).size).toBe(4);
      for (const g of got) expect(NPC_NAMES).toContain(g);
    }
  });
  it('no pide más de los que hay', () => {
    expect(pickNpcNames(99, () => 0)).toHaveLength(NPC_NAMES.length);
  });
});
