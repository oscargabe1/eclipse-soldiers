# Eclipse Soldiers

Juego de navegador: top-down shooter estilo king of the hill, en pixel art. El nombre es provisional.
Este repositorio construye el MVP local: 1 jugador contra 3 NPC, solo en el mapa Arcos.

- Qué hay que construir y con qué valores: `docs/SPEC.md`. Es la fuente de verdad.
- Cómo se ve y se siente: `referencia/demo/` (sírvela con `npx serve referencia/demo` y ábrela en el navegador).
- Multijugador: `docs/MULTIJUGADOR.md`. Es para después del MVP.
- `siguiente-release/` guarda el mapa Aspas. No lo uses en el MVP.
- `assets/audio/songs/` son las canciones de Oscar. No las muevas, renombres ni borres.
- Si la demo y el SPEC se contradicen, gana el SPEC. Si el SPEC no dice algo, copia la demo.

## Stack
TypeScript estricto, Vite, Canvas 2D y Vitest. La demo está hecha en JavaScript con el mismo Canvas 2D, en un solo archivo: copia sus fórmulas de dibujo y valores, no su organización. Sin motor de juego ni framework de interfaz. Los menús son HTML y CSS sobre el canvas.

## Arquitectura
La regla principal es separar las reglas del juego de lo que se dibuja, porque después las mismas reglas correrán en un servidor para el multijugador.

- `src/sim/`: reglas puras. `step(state, inputs, dt)` con paso fijo de 1/60 s. No usa DOM, canvas, `Date.now()` ni `Math.random()`. El azar sale de un generador con semilla guardado en el estado.
- `src/sim/config.ts`: todos los valores ajustables del SPEC, en un solo lugar.
- `src/npc/`: cada NPC lee el estado y produce el mismo tipo de `Input` que un humano. Nunca modifica el estado directamente.
- `src/render/`: dibuja el estado e interpola entre pasos. Partículas, temblor de cámara y tintes viven aquí y no afectan las reglas.
- `src/audio/`: reproduce efectos a partir de los eventos y la lista de canciones. Tampoco afecta las reglas.
- `src/input/`: teclado y mouse a `Input`.
- `src/ui/`: inicio, sala de espera, pausa, marcadores y fin de partida.
- `src/session/`: id de sesión.

`step` devuelve eventos (disparo, bloqueo, daño, golpe, muerte, reaparición, victoria) y el render y el audio los usan para los efectos.

## Convenciones
- Nombres de código en inglés. Textos para el jugador en español.
- Pixel art: `imageSmoothingEnabled = false` y escala nítida.
- Sistema de coordenadas de la simulación: píxeles del mundo, 1536 x 960, origen arriba a la izquierda. El JSON del mapa está en unidades y se convierte al cargar (1 unidad = 32 px, y invertida).
- No agregues dependencias ni funciones fuera del SPEC sin preguntar.

## Antes de dar algo por terminado
Corre `npm run test`, `npm run build` y prueba el juego en el navegador con `npm run dev`.
