import fontJson from '../../public/assets/font.json';

/** Nombre listo para la fuente de píxeles: quita caracteres que no tiene. Vacío = "Player #n" (n = lugar + 1). */
export function displayName(raw: string, slot: number): string {
  const clean = [...raw.normalize('NFC')].filter((c) => fontJson.caracteres.includes(c)).join('').trim();
  return clean || `Player #${slot + 1}`;
}

/** Nombres de más de 10 caracteres se recortan en el marcador pequeño. */
export const shortName = (t: string) => ([...t].length > 10 ? [...t].slice(0, 9).join('') + '.' : t);
