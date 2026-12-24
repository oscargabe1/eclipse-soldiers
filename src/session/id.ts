/** 32 símbolos sin I, L, O ni U. */
export const SESSION_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LENGTH = 24;

/** Id de sesión: 24 caracteres al azar en grupos de 4 (120 bits), con `crypto.getRandomValues`. */
export function newSessionId(fill: (a: Uint8Array) => Uint8Array = (a) => crypto.getRandomValues(a)): string {
  const bytes = fill(new Uint8Array(LENGTH));
  let out = '';
  bytes.forEach((v, i) => {
    if (i && i % 4 === 0) out += '-';
    out += SESSION_ALPHABET[v & 31];
  });
  return out;
}
