import arcosJson from '../public/assets/mapa-arcos.json';
import { Controls } from './input/controls';
import { loadAssets } from './render/assets';
import { Renderer, snapshot, type Snapshot } from './render/renderer';
import { TICK } from './sim/config';
import { buildMap, type MapJson } from './sim/map';
import { createGame, step } from './sim/step';
import { IDLE_INPUT, type Input } from './sim/types';

const PLAYER = 0;
/** Si un cuadro tarda mucho (pestaña oculta), no se intenta alcanzar todo el tiempo perdido. */
const MAX_FRAME = 0.25;

async function main(): Promise<void> {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const stage = document.getElementById('stage') as HTMLElement;
  const assets = await loadAssets();
  const renderer = new Renderer(canvas, assets);
  const controls = new Controls(canvas, () => renderer.view);

  const map = buildMap(arcosJson as MapJson);
  const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
  const state = createGame(map, seed);

  const fit = () => renderer.resize(stage.clientWidth, stage.clientHeight);
  new ResizeObserver(fit).observe(stage);
  fit();
  canvas.focus({ preventScroll: true });
  if (import.meta.env.DEV) Object.assign(window, { __game: { state, renderer } });

  let prev: Snapshot | null = null;
  let acc = 0;
  let last = performance.now();
  let first = true;

  const frame = (now: number) => {
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= TICK) {
      acc -= TICK;
      prev = snapshot(state);
      const me = state.soldiers[PLAYER]!;
      // Etapa 1: los otros 3 soldados se quedan quietos.
      const inputs: Input[] = state.soldiers.map((s) =>
        s.id === PLAYER ? controls.take(me, renderer.camera.x, renderer.camera.y) : { ...IDLE_INPUT, aim: s.angle },
      );
      renderer.onEvents(step(state, inputs, TICK), PLAYER);
    }
    renderer.draw(state, prev, acc / TICK, PLAYER, dt, first);
    first = false;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

main().catch((err: unknown) => {
  console.error(err);
  document.body.textContent = 'No se pudo cargar el juego. Recarga la página.';
  document.body.style.color = '#fff';
});
