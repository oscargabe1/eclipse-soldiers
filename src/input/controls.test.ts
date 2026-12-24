import { describe, expect, it } from 'vitest';
import { moveCursor } from './controls';

const view = { width: 640, height: 360 };

describe('moveCursor', () => {
  it('suma el movimiento', () => {
    expect(moveCursor(100, 100, 12.5, -20, view)).toEqual([112.5, 80]);
  });

  it('no deja salir el cursor de la vista', () => {
    expect(moveCursor(10, 10, -50, -50, view)).toEqual([0, 0]);
    expect(moveCursor(630, 350, 500, 500, view)).toEqual([639, 359]);
  });
});
