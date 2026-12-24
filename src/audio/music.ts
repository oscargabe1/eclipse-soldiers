import { isSong, naturalOrder } from './playlist';

// La lista se arma sola con lo que haya en assets/audio/songs. Vite copia cada archivo al compilar.
const found = import.meta.glob('/assets/audio/songs/*.{mp3,m4a,ogg,wav,flac,MP3,M4A,OGG,WAV,FLAC}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

export const SONGS: string[] = naturalOrder(Object.keys(found).filter(isSong)).map((k) => found[k]!);

/**
 * Música en secuencia con un solo <audio> y el evento `ended`.
 * Sigue sonando entre pantallas; se detiene con la pestaña oculta y sigue donde iba al volver.
 */
export class Music {
  private audio = new Audio();
  private index = 0;
  private started = false;
  /** Canciones que fallaron seguidas: si fallan todas, deja de intentar. */
  private failures = 0;
  private volume = 0.35;
  private enabled = true;
  private ducked = false;

  constructor(private songs: string[] = SONGS) {
    this.audio.preload = 'auto';
    this.audio.addEventListener('ended', () => this.next());
    this.audio.addEventListener('playing', () => (this.failures = 0));
    this.audio.addEventListener('error', () => this.fail());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.audio.pause();
      else this.resume();
    });
  }

  get current(): string | null {
    return this.started ? (this.songs[this.index] ?? null) : null;
  }

  /** Empieza con el primer clic o tecla. */
  start(): void {
    if (this.started || !this.songs.length) return;
    this.started = true;
    this.load();
  }

  private load(): void {
    this.audio.src = this.songs[this.index]!;
    this.apply();
    this.resume();
  }

  private resume(): void {
    if (!this.started || document.hidden || this.failures >= this.songs.length) return;
    this.audio.play().catch(() => {
      /* el navegador aún no lo permite o el archivo falló: lo maneja 'error' */
    });
  }

  private next(): void {
    this.index = (this.index + 1) % this.songs.length;
    this.load();
  }

  private fail(): void {
    this.failures++;
    if (this.failures >= this.songs.length) return; // fallaron todas: no seguir intentando
    this.next();
  }

  setVolume(v: number): void {
    this.volume = v;
    this.apply();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.apply();
  }

  /** En pausa baja a la mitad. */
  setDucked(on: boolean): void {
    this.ducked = on;
    this.apply();
  }

  private apply(): void {
    this.audio.muted = !this.enabled;
    this.audio.volume = Math.max(0, Math.min(1, this.volume * (this.ducked ? 0.5 : 1)));
  }
}
