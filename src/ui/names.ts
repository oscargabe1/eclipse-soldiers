import fontJson from '../../public/assets/font.json';
import { PLAYER_SLOTS } from '../sim/config';

/** Nombre listo para la fuente de píxeles: quita caracteres que no tiene. Vacío = "Player #n". */
export function displayName(raw: string, slot: number): string {
  const clean = [...raw.normalize('NFC')].filter((c) => fontJson.caracteres.includes(c)).join('').trim();
  return clean || (slot === 0 ? 'Player #1' : (PLAYER_SLOTS[slot]?.name ?? `Player #${slot + 1}`));
}

/** Nombres de más de 10 caracteres se recortan en el marcador pequeño. */
export const shortName = (t: string) => ([...t].length > 10 ? [...t].slice(0, 9).join('') + '.' : t);
