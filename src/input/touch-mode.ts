/**
 * Modo táctil: empieza activo si el puntero principal es un dedo, se activa con el primer toque y se apaga
 * con una tecla o con el mouse. No se decide por el ancho de pantalla ni por el navegador.
 */
export class TouchMode {
  active = matchMedia('(pointer: coarse)').matches;
  onChange: (active: boolean) => void = () => {};

  constructor() {
    document.documentElement.classList.toggle('touch', this.active);
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'touch') this.set(true);
        else if (e.pointerType === 'mouse') this.set(false);
      },
      { capture: true },
    );
    window.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) this.set(false);
      },
      { capture: true },
    );
    window.addEventListener(
      'keydown',
      (e) => {
        // El teclado virtual del celular también manda teclas al escribir el nombre.
        if (e.target instanceof HTMLInputElement) return;
        this.set(false);
      },
      { capture: true },
    );
  }

  set(on: boolean): void {
    if (on === this.active) return;
    this.active = on;
    document.documentElement.classList.toggle('touch', on);
    this.onChange(on);
  }
}
