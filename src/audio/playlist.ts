/** Ordena por nombre de archivo con orden natural (2 antes que 10). */
export function naturalOrder(paths: string[]): string[] {
  const file = (p: string) => p.slice(p.lastIndexOf('/') + 1);
  return [...paths].sort((a, b) => file(a).localeCompare(file(b), undefined, { numeric: true, sensitivity: 'base' }));
}

/** Extensiones de audio aceptadas, en minúsculas o mayúsculas. */
export const isSong = (p: string) => /\.(mp3|m4a|ogg|wav|flac)$/i.test(p);
