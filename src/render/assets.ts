import fontJson from '../../public/assets/font.json';
import riflesJson from '../../public/assets/rifles.json';
import { AMBIENCE, AMBIENCES, PLAYER_SLOTS } from '../sim/config';

/** Todas las imágenes se cargan por nombre desde aquí. */
const BASE = `${import.meta.env.BASE_URL}assets/`;

export const imageUrl = (name: string) => `${BASE}${name}.png`;

export function loadImage(name: string): Promise<HTMLImageElement> {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => fail(new Error(`No se pudo cargar ${name}`));
    img.src = imageUrl(name);
  });
}

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function context(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = c.getContext('2d');
  if (!g) throw new Error('Canvas 2D no disponible');
  g.imageSmoothingEnabled = false;
  return g;
}

/** Oscurece el sprite multiplicando por el tono del ambiente (`shadeTo` de la demo). */
export function shadeTo(img: CanvasImageSource & { width: number; height: number }, tone: string): HTMLCanvasElement {
  const o = makeCanvas(img.width, img.height);
  const q = context(o);
  q.drawImage(img, 0, 0);
  q.globalCompositeOperation = 'multiply';
  q.fillStyle = tone;
  q.fillRect(0, 0, o.width, o.height);
  q.globalCompositeOperation = 'destination-in';
  q.drawImage(img, 0, 0);
  return o;
}

export interface Assets {
  background: HTMLImageElement;
  /** Sprites ya oscurecidos, en el orden de PLAYER_SLOTS. */
  soldiers: HTMLCanvasElement[];
  font: HTMLImageElement;
  fontChars: string;
  rifle: string[];
}

export async function loadAssets(): Promise<Assets> {
  const amb = AMBIENCES[AMBIENCE];
  const [background, font, ...sprites] = await Promise.all([
    loadImage(amb.image),
    loadImage('font'),
    ...PLAYER_SLOTS.map((p) => loadImage(p.sprite)),
  ]);
  return {
    background,
    font,
    fontChars: fontJson.caracteres,
    soldiers: sprites.map((s) => shadeTo(s, amb.tone)),
    rifle: riflesJson.asalto,
  };
}
