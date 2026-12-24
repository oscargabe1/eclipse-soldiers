# Eclipse Soldiers: versión para celular

Complementa a `docs/SPEC.md`. Donde se contradigan, en pantallas táctiles manda este documento: la sección 12 del SPEC dejaba fuera los controles táctiles y ahora sí van. En computadora no cambia nada.

La referencia que funciona está en `referencia/movil/`. `movil.js` tiene la entrada táctil, el acomodo y el dibujo del HUD. `motor.js` y `pagina.js` son apoyo de la demo y no se copian.

## 1. Objetivo
Si el juego se abre en un celular o tableta, se adapta solo: controles táctiles, HUD y menús del tamaño correcto. Es el mismo juego, con las mismas reglas y el mismo enlace.

## 2. Estado de las decisiones
| Tema | Valor | Quién |
|---|---|---|
| Palanca de movimiento abajo a la izquierda, semitransparente | sí | Oscar |
| Palanca de disparo abajo a la derecha; dispara sin parar mientras se usa | sí | Oscar |
| Botones de munición y de escudo junto a la palanca de disparo | sí | Oscar |
| Botón de pausa | arriba a la derecha | lugar propuesto |
| Botón de golpe | encima de la palanca de disparo | Oscar, al elegir el acomodo A |
| Acomodo `A` (Arco) | sí | Oscar |
| Un disparo cada 0.25 s | por defecto | propuesto, Oscar elige |
| Opacidad 0.55 | por defecto | propuesto, Oscar elige |

Todo vive en un solo objeto de `config.ts` para cambiarlo sin tocar código.

## 3. Cuándo se usa
- Se activa con el primer `pointerdown` de tipo `touch`, o desde el inicio si `matchMedia('(pointer: coarse)')` es verdadero.
- Si después llega una tecla o un mouse, se oculta. Un nuevo toque lo regresa.
- No detectes por ancho de pantalla ni por el nombre del navegador.

## 4. Medidas
En px de CSS, para una pantalla horizontal de 390 px de alto. Multiplica todo por `s = clamp(alto / 390, 0.84, 1.2)`.

| Elemento | Medida |
|---|---|
| Radio de las palancas | 58 |
| Radio de la perilla | 25 |
| Separación de las palancas a la orilla, después del área segura | 22 |
| Distancia del centro de la palanca al centro de cada botón | 104 |
| Radio de munición | 30 |
| Radio de escudo y golpe | 28 |
| Radio de pausa | 19, sin escalar |
| Zona táctil extra | 9 en botones, 26 en la palanca derecha |

**Vista:** en celular se ven 360 px del juego de alto (`escala = alto / 360`), y a lo ancho lo que quepa. Ajusta si la pantalla mostraría más que el mapa completo. No uses la escala fija de 2 del SPEC: en un celular se vería muy poco mapa.

**Área segura:** suma `env(safe-area-inset-*)` a los cuatro lados y pon `viewport-fit=cover`. El mapa llega hasta la orilla; los controles y el texto, no.

## 5. Acomodo
Ángulos desde el centro de la palanca: 0 es a la derecha y 90 es arriba.

| | Munición | Escudo | Golpe |
|---|---|---|---|
| **A: Arco** | derecha, 177° | derecha, 132° | derecha, 87° |

`movil.js` también trae los acomodos B y C de la demo. Quedaron descartados: no los implementes.

Arriba:
- **Izquierda:** el marcador pequeño de siempre. Tocarlo abre la tabla completa, que en computadora sale con Tab. Otro toque la cierra.
- **Derecha:** rifle del color de la munición, las 5 barras de vida debajo y el botón de pausa en la esquina.
- Las barras de Q y E no se dibujan: cada recarga se ve en su propio botón.
- Los botones de texto Pausa y Sonido de abajo a la izquierda se ocultan. El volumen está en Pausa.

## 6. Comportamiento

**Palanca izquierda (mover)**
- Flotante: su centro aparece donde cae el dedo, en el 45% izquierdo de la pantalla y por debajo del 28% superior. Al soltar vuelve a su lugar.
- Zona muerta: 22% del radio. Fuera de ella la velocidad siempre es la normal, igual que con WASD.

**Palanca derecha (apuntar y disparar)**
- Fija. La dirección se mide desde su centro, así que tocar una orilla ya apunta hacia ese lado.
- Zona muerta: 30% del radio. Dentro no dispara ni gira.
- Fuera de ella el soldado mira en esa dirección y dispara cada 0.25 s hasta soltar.
- Al soltar conserva la última dirección. Es importante: el escudo sigue protegiendo hacia donde quedó.
- Mover la palanca izquierda nunca gira al soldado.
- Línea de puntos desde el rifle, hasta 230 px o la primera barrera, mientras se apunta. Reemplaza al cursor del mouse.
- Sin ayuda de puntería.

**Botones**
- Actúan en `pointerdown`, no en `click`.
- Si dos zonas se enciman gana el botón más cercano, y los botones ganan a las palancas.
- Usan las mismas recargas que Q, E y Espacio.
- Vibración corta con `navigator.vibrate` si existe. No la des por hecha.

**Varios dedos**
- Cada dedo se sigue por su `pointerId`. Un dedo que empezó en una palanca es de ella hasta soltarse, aunque pase sobre un botón.
- `pointercancel`, `lostpointercapture`, pérdida de foco, pausa y cambio de pantalla sueltan todo. Un soldado que sigue caminando solo es el error más común aquí.

**Relación con la simulación**
- `src/sim/` no cambia. El módulo táctil produce el mismo `Input` que teclado y mouse. El disparo continuo son pulsos de disparo cada 0.25 s creados por la entrada, no una regla nueva.
- En computadora sigue siendo un disparo por clic, con mínimo de 0.15 s. El servidor valida ese mismo mínimo para todos.

## 7. Dibujo
- En el mismo canvas y con los mismos píxeles del juego. Ver `button`, `stick`, `icon` y `aimLine`.
- **Palanca derecha:** toma el color de la munición activa, blanco con azul o negro con rojo.
- **Munición:** las dos balas, la activa grande y al frente.
- **Escudo:** el anillo como está ahora, con el frente arriba. Al girar, el icono también se invierte.
- **Golpe:** el rifle pegando con la culata.
- **Recarga:** el botón baja a 60% de su opacidad y su borde ámbar se completa en el sentido del reloj. Si se toca antes de tiempo, el borde sale rojo un momento.
- **Presionado:** opacidad completa y borde ámbar, para que se note alrededor del dedo.
- **Opacidad:** palancas 0.55 en reposo y 0.74 en uso; botones 0.75.
- Guarda cada control ya dibujado en un canvas aparte y copia con `drawImage`. Vuelve a dibujarlo solo si cambia su estado o la pantalla.

## 8. Pantalla horizontal
- Sala de espera, partida, pausa y fin de partida van siempre en horizontal. El inicio funciona en vertical y horizontal, porque ahí se escribe el nombre.
- En Android, al presionar Jugar pide pantalla completa y luego `screen.orientation.lock('landscape')`. Ambas pueden fallar: sigue sin ellas.
- Safari en iPhone no permite pantalla completa a una página ni bloquear la orientación (revisado en diciembre de 2026). Por eso, si la pantalla está vertical, el escenario completo se gira 90° con CSS y la persona solo gira el teléfono. Funciona aunque tenga bloqueada la rotación. Hay que girar también los toques y el área segura: ver `fit` y `local`.
- Para jugar sin las barras de Safari se puede agregar el juego a la pantalla de inicio. Incluye un manifest con `display: "fullscreen"`, `orientation: "landscape"`, iconos y `apple-mobile-web-app-capable`.
- Usa `innerWidth` e `innerHeight`, y recalcula en `resize`. No uses `100vh`.

## 9. Otras pantallas
Deben caber sin deslizar desde 568 x 320. Botones de 44 px de alto como mínimo y campos con letra de 16 px o más, para que el iPhone no haga zoom.
- **Sala de espera:** jugadores a la izquierda; mapa e id a la derecha; abajo Iniciar partida, Volver y Compartir enlace. El enlace completo no se muestra.
- **Compartir enlace:** usa `navigator.share` si existe, si no, copia. Con una dirección `http://192.168...` ninguno de los dos funciona en el celular: muestra el enlace seleccionado para copiarlo a mano.
- **Pausa:** igual que ahora, con los dos volúmenes. En multijugador la partida sigue mientras el menú está abierto.
- **Fin de partida:** la misma animación, con la tabla compacta.

## 10. Navegador
- En el canvas: `touch-action: none`, `user-select: none`, `-webkit-touch-callout: none` y `preventDefault()` en `touchstart`, `touchmove` y `touchend` con `{ passive: false }`. Evita la lupa, el zoom por doble toque y que la página se deslice.
- `overscroll-behavior: none` durante la partida.
- Al ocultarse la pestaña: pausa local y suelta los controles. En multijugador solo suelta los controles.
- Audio: se activa con el primer toque, y se reanuda al volver a la pestaña.

## 11. Criterios de aceptación
Con prueba automática:
- [ ] Mover con un dedo y disparar con otro al mismo tiempo.
- [ ] Tocar munición no interrumpe el movimiento.
- [ ] Soltar la palanca derecha detiene los disparos y conserva la dirección.
- [ ] Con la palanca sostenida 10 s salen entre 38 y 41 disparos.
- [ ] Munición y escudo respetan 1.5 s y 3 s.
- [ ] `pointercancel` y la pausa sueltan las palancas.
- [ ] Con el teléfono en vertical, los toques caen donde deben.
- [ ] En 568x320, 667x331, 844x390, 932x430 y 1180x820 ningún control se encima con otro ni sale del área segura, y los menús caben sin deslizar.
- [ ] Las pruebas de `src/sim/` siguen pasando sin cambios.

En un teléfono real, iPhone y Android si se puede:
- [ ] No hay zoom, lupa ni deslizamiento al jugar rápido.
- [ ] Los pulgares no tapan al soldado ni el marcador.
- [ ] Se mantiene cerca de 60 cuadros por segundo con tormenta. Si no, baja la lluvia como dice el SPEC.
- [ ] En computadora todo se ve y se juega igual que antes.
