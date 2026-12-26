# Eclipse Soldiers: especificación del MVP

## 1. Objetivo
Una partida completa y divertida en el navegador, en la computadora de Oscar: un jugador contra 3 NPC, de la pantalla de inicio a la pantalla de victoria. El multijugador en línea viene después, pero el código se organiza desde ahora para permitirlo.

## 2. Reglas
- Todos contra todos, 4 soldados.
- **Colina:** círculo en el centro del mapa. Un soldado suma tiempo solo si es el único vivo dentro. Con dos o más, el conteo de todos se pausa.
- **Victoria:** gana el primero en acumular 60 segundos. La partida termina en ese momento.
- El tiempo se muestra solo en segundos enteros (45, no 0:45).
- **Munición:** cada soldado dispara balas blancas o negras y alterna entre ellas.
- **Escudo:** siempre activo, circular. La mitad de enfrente es blanca y la de atrás, negra. Cada mitad detiene solo las balas de su color y deja pasar las del otro. Gira con el cuerpo.
- **Giro del escudo:** invierte los colores de las mitades hasta que se vuelva a usar.
- **Recuperación:** todos los soldados, jugador y NPC, recuperan 1 de vida cada 3 segundos sin pasar de 5. El reloj corre mientras les falte vida y recibir daño no lo reinicia.
- **Golpe:** quita 1 de vida, atraviesa el escudo y empuja lejos. Sirve para sacar rivales de la colina. No atraviesa barreras.
- **Balas:** rebotan en los obstáculos y en la orilla del mapa. Después de rebotar pueden dañar a quien las disparó, pero solo si antes salieron de su escudo. Así, disparar pegado a un muro no te daña.
- **Muerte y reaparición:** se reaparece en uno de los 8 puntos al azar. Se prefieren los que no tengan un soldado vivo cerca. Si todos tienen, cualquiera.
- Al empezar, los 4 soldados salen de puntos distintos.
- Al reaparecer se recupera toda la vida, el escudo vuelve a su posición normal y las recargas quedan listas. Se conserva el color de munición.

## 3. Controles
| Entrada | Acción |
|---|---|
| W A S D | Moverse (la diagonal no es más rápida) |
| Mouse | Apuntar |
| Clic | Disparar, un disparo por clic |
| Q | Cambiar munición |
| E | Girar el escudo |
| Espacio | Golpear |
| Tab (mantener) | Ver el marcador; se cierra al soltar |
| M | Activar o quitar todo el audio, efectos y música |
| Esc | Pausa |

Si la ventana pierde el foco, se sueltan todas las teclas y se cierra el marcador.

Durante la partida el mouse queda capturado en el juego (Pointer Lock) y se dibuja una mira propia, para que el cursor no salga de la ventana. Si el navegador lo suelta (Esc, cambio de ventana), se abre la Pausa; Continuar lo vuelve a capturar. Si no se puede capturar, el siguiente clic en el juego lo captura sin disparar.

## 4. Valores
Los marcados con (Oscar) los decidió él. Los demás son los de la demo y se pueden ajustar jugando.

| Valor | Cantidad |
|---|---|
| Vida (Oscar) | 5 |
| Meta (Oscar) | 60 s |
| Reaparición (Oscar) | 3 s |
| Recuperación de vida (Oscar) | 1 cada 3 s, máximo 5 |
| Tamaño del mundo | 1536 x 960 px |
| Radio de la colina | 125 px |
| Velocidad del jugador | 95 px/s |
| Velocidad de los NPC | 82 px/s |
| Hitbox contra balas | círculo de 23 px de radio, 3 px hacia atrás del centro (antes 15) |
| Radio para chocar con obstáculos | 14 px |
| Separación mínima entre soldados | 36 px entre centros |
| Radio del escudo | 51.8 px |
| Velocidad de la bala | 330 px/s |
| Rebotes de la bala | 2; el tercer choque la elimina |
| Tiempo mínimo entre disparos | 0.15 s |
| Recarga de cambio de munición | 1.5 s |
| Recarga del giro del escudo | 3 s |
| Duración del giro | 0.28 s |
| Alcance del golpe | 88 px entre centros, 60 grados a cada lado |
| Golpe | conecta a los 0.10 s; 0.55 s entre golpes |
| Empuje (Oscar: distancia media) | 160 px, con freno exponencial 4.5 por segundo (velocidad inicial 720 px/s) |
| Rebote de un soldado empujado contra un obstáculo | conserva 35% de la velocidad, sin daño |
| Distancia para considerar libre un punto de reaparición | 260 px |

Para que una bala rápida no atraviese nada, mueve cada bala en al menos 4 pasos cortos por tick. Si la punta del rifle queda dentro o detrás de un obstáculo o fuera del mapa, la bala sale desde el centro del soldado.

## 5. Mapa Arcos
`public/assets/mapa-arcos.json` trae barreras, barriles y los 8 puntos de reaparición. `arena-arcos.png` es la imagen de fondo y ya incluye los obstáculos dibujados. Los puntos son las 4 esquinas y la mitad de cada lado. **No se dibujan ni se numeran durante la partida.**

La imagen mide 1736 x 1160 px: el área jugable de 1536 x 960 más 100 px de orilla por lado. Dibújala en (-100, -100). La orilla son edificios, árboles, vehículos y ruinas detrás de un barandal. El barandal coincide con el límite del área jugable, donde se detienen los soldados (a 20 px) y rebotan las balas.

El estilo es una ciudad cyberpunk oscura y mojada: las cuatro esquinas están arboladas y las calles que llevan a la colina, destruidas. La oscuridad, los charcos y las luces ya vienen en la imagen.

El mapa Aspas queda fuera del MVP. Está guardado en `siguiente-release/`.

## 6. Cámara y pantalla
- El juego ocupa toda la ventana. Los personajes conservan el tamaño de la demo: 1 px del juego equivale a 2 px de pantalla. Una pantalla más grande deja ver más mapa.
- Si la pantalla es tan grande que se vería más que el mapa completo, sube la escala.
- La cámara sigue al jugador con suavidad y puede asomarse 100 px fuera del área jugable, para mostrar la orilla y que el HUD no tape las esquinas.
- HUD arriba a la derecha: rifle en pixel art del color de la munición activa, recargas de Q y E, y las 5 barras de vida. La siguiente barra se va llenando mientras se recupera.
- **Marcador pequeño:** siempre visible durante la partida, arriba a la izquierda, a la misma altura que el rifle y con 60% de opacidad. Muestra solo nombre y segundos de los 4 jugadores, ordenados de mayor a menor. Los nombres de más de 10 caracteres se recortan. Ver `score` en la demo. Se oculta mientras se mantiene Tab. Los botones de Pausa y Sonido van abajo a la izquierda.
- El borde de la colina se pinta del color de quien está sumando y parpadea con varios colores cuando el conteo está en pausa.

## 7. NPC
Sencillos a propósito. No necesitan ser buenos.
- Eligen un destino: 65% de las veces dentro de la colina, si no, un punto al azar. Al llegar esperan entre 0.6 y 2.6 s y eligen otro. También cambian de destino cada 5 a 10 s.
- Llegan rodeando obstáculos con una cuadrícula de 16 px y búsqueda en anchura (BFS).
- Apuntan al soldado visible más cercano a menos de 430 px, sea el jugador u otro NPC, con un error de hasta 0.2 radianes. Giran a 5 rad/s.
- Disparan cada 0.5 a 1.4 s. A veces cambian al color que sí entra en el escudo que tienen enfrente.
- Golpean de vez en cuando si alguien está a menos de 80 px, y giran el escudo muy de vez en cuando.
- Usan las mismas reglas y recargas que el jugador.

## 8. Pantallas
1. **Inicio:** título, nombre del jugador (vacío = "Player #1", máximo 14 caracteres, se recuerda en localStorage), id de sesión con botones Copiar y Generar otro, botón Jugar (abre la sala de espera) y "Unirse con un id" desactivado.
2. **Sala de espera:** a la izquierda, lista de 4 lugares con soldado, nombre y estado. A la derecha, la imagen del mapa. También muestra el id con botón Copiar y los botones Iniciar partida y Volver. En el MVP el primer lugar es del jugador ("Tú, listo") y los otros tres son NPC con nombres sorteados sin repetir de `NPC_NAMES` en `config.ts` (Ghost, Viper, Noob, Smoke, Falcon, Lobo, Jeff, Charlie, Rambo, Arnie). El botón "Simular invitado" de la demo no va en el MVP.
3. **Juego.**
4. **Pausa:** Continuar, Salir al inicio y dos controles de volumen, música y efectos.
5. **Marcador (Tab):** tabla ordenada por segundos, con jugador, segundos, bajas y muertes.
6. **Fin de partida:** el juego se detiene y corre la animación de la demo (`drawWin`):
   - 0 a 1.1 s: destello, onda del color del ganador y la cámara se acerca a él. El fondo se oscurece y su escudo se vuelve un eclipse con rayos.
   - 0.75 s: cae el título, "¡VICTORIA!" si ganó el jugador o "DERROTA" si ganó otro. Después, el nombre y sus segundos.
   - 2.5 s: el ganador se mueve a un lado y entra la tabla final, fila por fila, con Jugar otra vez (empieza de inmediato) y Volver al inicio.
   - Un clic o una tecla adelanta la animación. Con `prefers-reduced-motion` se pasa directo a la tabla.

## 9. Id de sesión
- 4 caracteres al azar, por ejemplo `7KQ2`, fácil de dictar y escribir. Alfabeto de 32 símbolos sin I, L, O ni U: `0123456789ABCDEFGHJKMNPQRSTVWXYZ` (unas 1 M combinaciones). Se genera con `crypto.getRandomValues`. Al escribirlo no importan mayúsculas, espacios ni guiones; I y L cuentan como 1 y O como 0.
- En el MVP solo se muestra y se copia. No conecta con nada.

Más adelante el id será el nombre de una sala en un servidor. El plan está en `docs/MULTIJUGADOR.md`; no lo construyas todavía. Por eso en el MVP la simulación no toca la pantalla y los NPC producen los mismos `Input` que una persona.

## 10. Assets
En `public/assets/`:
- `soldado-*.png`: 112 x 112 px, vistos desde arriba y mirando hacia arriba. Se oscurecen al cargar multiplicando por el tono del ambiente (ver `shadeTo` en la demo).

| Lugar | Archivo | Color en marcadores |
|---|---|---|
| 1, jugador | `soldado-mostaza.png` | `#d9ae55` |
| 2, NPC | `soldado-azul.png` | `#9bbbe0` |
| 3, NPC | `soldado-vino.png` | `#d9788a` |
| 4, NPC | `soldado-agua.png` | `#86c6a2` |

- `rifles.json`: rifle del HUD como cuadrícula de píxeles.
- `font.png` y `font.json`: fuente de píxeles con acentos para el texto dentro del canvas.
- Colores: bala y mitad blanca, núcleo `#ffffff`, sombra `#a9c6d8`, borde `#53c8ff`. Bala y mitad negra, núcleo `#0b080c`, sombra `#4a3238`, borde `#ff3a20`. Acento de la interfaz `#f0a92c`.
- El escudo, las balas y los efectos se dibujan por código. Ver `ring`, `draw` y `kill` en `referencia/demo/index.html`.

Carga las imágenes por nombre desde un solo lugar y no pongas colores de jugador fuera de `config.ts`.

## 11. Efectos
- Daño: el soldado se tiñe de rojo semitransparente durante 0.32 s.
- Muerte: explosión con temblor de cámara corto. Respetar `prefers-reduced-motion`.
- Bloqueo: destello en el punto del escudo donde pegó la bala.

### Sonidos
Los eligió Oscar. Los archivos finales están en `public/assets/sonidos/`, ya con el volumen parejo entre ellos. Se reproducen con Web Audio a partir de los eventos de la simulación.

| Archivo | Cuándo suena |
|---|---|
| `disparo-blanco.wav`, `disparo-negro.wav` | Al disparar, según la munición |
| `absorcion-blanca.wav`, `absorcion-negra.wav` | Cuando el escudo detiene una bala de ese color |
| `dano.wav` | Una bala impacta en un soldado |
| `rebote.wav` | Una bala rebota en un obstáculo o en la orilla |
| `cambio-municion.wav` | Al cambiar munición con Q. No suena si está en recarga |
| `giro-escudo.wav` | Al girar el escudo con E. No suena si está en recarga |
| `golpe.wav` | El golpe conecta |
| `muerte.wav` | Explosión al morir |

- El volumen baja con la distancia al jugador hasta apagarse a 750 px, y el sonido se inclina a la izquierda o a la derecha según de dónde viene.
- El tono varía al azar un 4% para que no canse, y el mismo sonido no se repite antes de 0.03 s.
- El navegador solo permite audio después del primer clic o tecla: crea el `AudioContext` en ese momento.
- La preferencia de sonido se guarda en localStorage.
- Se generaron con `herramientas/sonidos_modernos.py` y `herramientas/sonidos_arcade.py` (Python con numpy y scipy). No hace falta correrlos: los archivos finales ya están listos.

### Música
Las canciones son de Oscar y ya están en su carpeta, en `assets/audio/songs/` (6 canciones). No las muevas, renombres ni conviertas.
- Suenan en secuencia, en orden de nombre de archivo con orden natural (2 antes que 10). Al terminar la última, vuelve a la primera.
- La lista se arma sola con lo que haya en la carpeta. Con Vite: `import.meta.glob('/assets/audio/songs/*.{mp3,m4a,ogg,wav,flac}', { eager: true, query: '?url', import: 'default' })`. Contempla también extensiones en mayúsculas. Si la carpeta está vacía, el juego funciona sin música.
- Usa un solo elemento `<audio>` y el evento `ended`. No las decodifiques completas en memoria como los efectos.
- Empieza con el primer clic o tecla, porque el navegador no permite audio antes. Sigue sonando sin cortes entre inicio, sala, partida y fin de partida.
- En pausa baja a la mitad del volumen. Si la pestaña queda oculta, se detiene, y sigue donde iba al volver.
- Volumen inicial: música 35%, efectos 100%. Se guardan en localStorage. M silencia todo.
- Si una canción no carga, pasa a la siguiente. Si fallan todas, no lo sigas intentando.

### Tormenta
Lluvia y salpicaduras dibujadas por código, debajo de escudos, proyectiles y HUD. Ver `rain`, `splash` y `pace` en la demo. Es lo único del ambiente que se dibuja en cada cuadro.
- La gota y las salpicaduras se dibujan una sola vez en un canvas aparte y luego se copian con `drawImage`.
- Si los cuadros tardan más de 26 ms de forma seguida, baja la cantidad de gotas 40% cada vez.
- Sin lluvia cuando el sistema pide reducir movimiento.

El ambiente es un valor de `config.ts`. Oscar eligió tormenta. Los otros dos son reserva por si el rendimiento lo pide, y sus imágenes solo se cargan si se usan:

| Ambiente | Imagen | Gotas | Salpicaduras | Velocidad de la gota (x, y) | Opacidad | Tono de los soldados |
|---|---|---|---|---|---|---|
| `tormenta` (por defecto) | `arena-arcos.png` | 170 | 70 | -190, 620 px/s | 0.42 | `#cdd3e4` |
| `lluvia` | `arena-arcos-lluvia.png` | 80 | 34 | -90, 470 px/s | 0.36 | `#dfe3f0` |
| `noche` | `arena-arcos-noche.png` | 0 | 0 | sin lluvia | 0 | `#f4f4fb` |

Las cantidades son por cada 640 x 360 px visibles.

## 12. Fuera del MVP
Conexión en línea, mapa Aspas, equipos, controles táctiles, cuentas, otras armas y las opciones de prueba de la demo.

## 13. Decisiones confirmadas por Oscar
- No hay protección al reaparecer.
- Cada clic es un disparo. Dejar presionado el botón no sigue disparando.
- La vida se queda en el HUD.
- Las canciones se pueden usar, también al publicar el juego.

## 14. Criterios de aceptación
Con prueba automática sobre `src/sim/`:
- [ ] Una bala blanca se detiene en la mitad blanca y atraviesa la negra, y al revés.
- [ ] Al usar el giro, el mismo disparo da el resultado contrario.
- [ ] 5 impactos matan a un soldado con la vida completa; 4 no.
- [ ] Un soldado solo en la colina durante 1 s suma 1 s. Con dos adentro, nadie suma.
- [ ] Al llegar a 60 s la partida termina y el tiempo deja de avanzar.
- [ ] Se reaparece a los 3 s en uno de los 8 puntos, y en muchas muertes salen los 8.
- [ ] Un soldado con 2 de vida llega a 3 a los 3 s y a 5 a los 9 s, y no pasa de 5.
- [ ] Una bala rebota en la orilla del mapa. Disparar pegado a un muro no daña a quien dispara.
- [ ] Una bala rebota 2 veces y desaparece en el tercer choque.
- [ ] El golpe quita 1 de vida, mueve al rival unos 160 px en campo libre y no atraviesa barreras.
- [ ] Q no responde antes de 1.5 s, ni E antes de 3 s.
- [ ] Con la misma semilla y los mismos `Input`, dos simulaciones terminan idénticas.
- [ ] 10 partidas de solo NPC terminan en menos de 15 minutos simulados cada una, sin que ninguno quede atorado.

En el navegador:
- [ ] El juego llena la ventana y se adapta al cambiar su tamaño.
- [ ] Durante la partida no se ven los puntos de reaparición ni sus números.
- [ ] Suena cada evento de la tabla de sonidos, y M los apaga.
- [ ] Las canciones de `assets/audio/songs/` suenan en secuencia y vuelven a empezar. El volumen de música y el de efectos se ajustan por separado.
- [ ] La lluvia no tapa escudos, proyectiles ni HUD.
- [ ] El marcador aparece solo mientras se mantiene Tab.
- [ ] El marcador pequeño muestra los mismos segundos que el de Tab.
- [ ] La sala de espera muestra a los 4 jugadores antes de empezar.
- [ ] Se puede ir de inicio a sala de espera, partida, victoria o derrota, y jugar otra vez sin recargar la página.
- [ ] Se mantiene a 60 cuadros por segundo en una laptop normal.
