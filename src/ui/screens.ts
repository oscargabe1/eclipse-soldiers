/** Acceso a los elementos HTML de las pantallas. */

export type ScreenId = 'menu' | 'lobby' | 'pause' | 'win';

export function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Falta #${id} en index.html`);
  return e as T;
}

/** Muestra una pantalla (o ninguna) y oculta las demás. */
export function showScreen(id: ScreenId | null): void {
  for (const s of ['menu', 'lobby', 'pause', 'win'] as const) el(s).hidden = s !== id;
}

/** Copia el id; si el navegador no deja usar el portapapeles, lo deja seleccionado. */
export async function copyText(button: HTMLButtonElement, source: HTMLElement): Promise<void> {
  let ok = true;
  try {
    await navigator.clipboard.writeText(source.textContent ?? '');
  } catch {
    ok = false;
    getSelection()?.selectAllChildren(source);
  }
  const label = button.textContent;
  button.textContent = ok ? 'Copiado' : 'Id seleccionado';
  setTimeout(() => (button.textContent = label), 1500);
}
