import type { SimEvent } from '../sim/types';

// Efectos de sonido con Web Audio a partir de los eventos de la simulación.

export const SOUNDS = [
  'disparo-blanco',
  'disparo-negro',
  'absorcion-blanca',
  'absorcion-negra',
  'dano',
  'rebote',
  'cambio-municion',
  'giro-escudo',
  'golpe',
  'muerte',
] as const;
export type SoundName = (typeof SOUNDS)[number];

/** Distancia al jugador a la que un sonido se apaga. */
export const HEAR_DISTANCE = 750;
/** Distancia a la que el sonido queda del todo a un lado. */
const PAN_DISTANCE = 500;
const PAN_MAX = 0.8;
/** Variación de tono al azar, para que no canse. */
const PITCH_SPREAD = 0.04;
/** El mismo sonido no se repite antes de este tiempo. */
const MIN_REPEAT = 0.03;
const GAIN = 1.1;

/** Qué sonido corresponde a cada evento (o null si ese evento no suena). */
export function soundFor(e: SimEvent): SoundName | null {
  switch (e.type) {
    case 'fire':
      return e.color === 'white' ? 'disparo-blanco' : 'disparo-negro';
    case 'block':
      return e.color === 'white' ? 'absorcion-blanca' : 'absorcion-negra';
    case 'damage':
      return e.melee ? null : 'dano'; // el golpe suena con el evento 'melee'
    case 'melee':
      return 'golpe';
    case 'bounce':
      return 'rebote';
    case 'swap':
      return 'cambio-municion';
    case 'spin':
      return 'giro-escudo';
    case 'death':
      return 'muerte';
    default:
      return null;
  }
}

/** Volumen (0..1) y lado (-0.8..0.8) según dónde suena respecto al jugador. */
export function spatial(x: number, y: number, lx: number, ly: number): { volume: number; pan: number } {
  const v = Math.max(0, 1 - Math.hypot(x - lx, y - ly) / HEAR_DISTANCE);
  return { volume: v * v, pan: Math.max(-PAN_MAX, Math.min(PAN_MAX, (x - lx) / PAN_DISTANCE)) };
}

/** Dónde ocurrió un evento, para el volumen y el lado. */
function where(e: SimEvent, positions: readonly { x: number; y: number }[]): { x: number; y: number } | null {
  if ('x' in e) return { x: e.x, y: e.y };
  if ('id' in e) return positions[e.id] ?? null;
  return null;
}

export class Sfx {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private buffers = new Map<SoundName, AudioBuffer>();
  private last = new Map<SoundName, number>();
  private volume = 1;
  private enabled = true;

  constructor(private baseUrl: string) {}

  /** El navegador solo deja crear el audio después del primer clic o tecla. */
  unlock(): void {
    if (!this.ctx) {
      const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!C) return;
      this.ctx = new C();
      const comp = this.ctx.createDynamicsCompressor();
      comp.connect(this.ctx.destination);
      this.out = this.ctx.createGain();
      this.out.connect(comp);
      this.apply();
      for (const name of SOUNDS) void this.load(name);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private async load(name: SoundName): Promise<void> {
    try {
      const res = await fetch(`${this.baseUrl}${name}.wav`);
      if (!res.ok) return;
      this.buffers.set(name, await this.ctx!.decodeAudioData(await res.arrayBuffer()));
    } catch {
      /* sin ese sonido el juego sigue */
    }
  }

  setVolume(v: number): void {
    this.volume = v;
    this.apply();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.apply();
  }

  private apply(): void {
    if (this.out) this.out.gain.value = this.enabled ? this.volume : 0;
  }

  get loaded(): number {
    return this.buffers.size;
  }

  play(name: SoundName, x: number, y: number, lx: number, ly: number): boolean {
    const ctx = this.ctx;
    const buffer = this.buffers.get(name);
    if (!ctx || !buffer || !this.enabled) return false;
    const { volume, pan } = spatial(x, y, lx, ly);
    const t = ctx.currentTime;
    if (volume <= 0.02 || t - (this.last.get(name) ?? -1) < MIN_REPEAT) return false;
    this.last.set(name, t);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = 1 - PITCH_SPREAD + Math.random() * 2 * PITCH_SPREAD;
    const gain = ctx.createGain();
    gain.gain.value = GAIN * volume;
    src.connect(gain);
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      gain.connect(p);
      p.connect(this.out!);
    } else gain.connect(this.out!);
    src.start();
    return true;
  }

  /** Reproduce los sonidos de los eventos de un paso. El oyente es el jugador. */
  onEvents(events: SimEvent[], positions: readonly { x: number; y: number }[], lx: number, ly: number): void {
    for (const e of events) {
      const name = soundFor(e);
      const at = name && where(e, positions);
      if (name && at) this.play(name, at.x, at.y, lx, ly);
    }
  }
}
