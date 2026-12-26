/** 32 símbolos sin I, L, O ni U. */
export const SESSION_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LENGTH = 4;

/** Id de sesión: 4 caracteres al azar (unas 1 M combinaciones), con `crypto.getRandomValues`. */
export function newSessionId(fill: (a: Uint8Array) => Uint8Array = (a) => crypto.getRandomValues(a)): string {
  let out = '';
  for (const v of fill(new Uint8Array(LENGTH))) out += SESSION_ALPHABET[v & 31];
  return out;
}

const ID = new RegExp(`^[${SESSION_ALPHABET}]{${LENGTH}}$`);

/** Acepta el id en minúsculas, con espacios o guiones, y confunde I/L con 1 y O con 0. Null si no es válido. */
export function normalizeRoomId(raw: string): string | null {
  const id = raw
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/[IL]/g, '1')
    .replace(/O/g, '0');
  return ID.test(id) ? id : null;
}
