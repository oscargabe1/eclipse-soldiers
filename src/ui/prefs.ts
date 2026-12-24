/** Preferencias guardadas en localStorage. Si el navegador lo bloquea, se usan los valores por defecto. */

const KEYS = {
  name: 'eclipse-soldiers:nombre',
  sound: 'eclipse-soldiers:sonido',
  music: 'eclipse-soldiers:musica',
  effects: 'eclipse-soldiers:efectos',
};

export const NAME_MAX = 14;
export const DEFAULT_MUSIC = 0.35;
export const DEFAULT_EFFECTS = 1;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* sin almacenamiento: solo dura esta sesión */
  }
}

function readVolume(key: string, fallback: number): number {
  const v = Number(read(key));
  return read(key) !== null && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
}

export const prefs = {
  get name(): string {
    return (read(KEYS.name) ?? '').slice(0, NAME_MAX);
  },
  set name(v: string) {
    write(KEYS.name, v.slice(0, NAME_MAX));
  },
  get sound(): boolean {
    return read(KEYS.sound) !== '0';
  },
  set sound(on: boolean) {
    write(KEYS.sound, on ? '1' : '0');
  },
  get music(): number {
    return readVolume(KEYS.music, DEFAULT_MUSIC);
  },
  set music(v: number) {
    write(KEYS.music, String(v));
  },
  get effects(): number {
    return readVolume(KEYS.effects, DEFAULT_EFFECTS);
  },
  set effects(v: number) {
    write(KEYS.effects, String(v));
  },
};
