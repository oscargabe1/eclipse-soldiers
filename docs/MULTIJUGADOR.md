# Multijugador: plan

Empieza cuando la partida contra NPC esté terminada y le guste a Oscar.

## Qué va a poder hacer Oscar
Abre el juego, comparte su id o un enlace con el id, la otra persona lo abre en su navegador y aparece en su sala de espera. La otra persona no instala nada. Los lugares vacíos los ocupan NPC, hasta completar 4.

## Por qué hace falta un servidor
El id por sí solo no conecta dos computadoras. Hace falta un programa que los dos navegadores puedan encontrar: recibe a cada persona, la pone en la sala de su id y lleva la partida oficial. Ese programa corre las mismas reglas de `src/sim/` y los mismos NPC de `src/npc/`.

## Dónde vive el código
Todo en este repositorio, para que el juego y el servidor usen siempre las mismas reglas.
- `src/net/protocol.ts`: los mensajes, su validación y la versión del protocolo. Lo usan los dos lados.
- `src/net/`: la conexión del navegador, la predicción del soldado propio y la interpolación de los demás.
- `server/`: Node y WebSocket (paquete `ws`), corrido con `tsx`. Un mapa de salas por id, y cada sala corre una simulación.

## No hace falta base de datos
- Las salas viven en la memoria del servidor. Ese mapa de salas es el registro de sesiones.
- El id tiene 120 bits al azar: nadie lo adivina, así que funciona como la llave de la sala.
- Si el servidor se reinicia, las partidas en curso se pierden. Es aceptable para partidas de 60 s.
- Una base de datos solo haría falta para cuentas, ranking, historial o varios servidores compartiendo salas.

## Etapa A: servidor en la computadora de Oscar
Sirve para jugar con alguien en el mismo Wi-Fi, sin contratar nada.
- `npm run lan` compila el juego y arranca el servidor. El servidor entrega `dist/` y el WebSocket en `/ws`, en una sola dirección.
- El servidor escribe en la terminal la dirección de la red local. La sala de espera muestra el enlace listo para compartir: `http://IP-DE-OSCAR:PUERTO/#ID`.
- macOS puede pedir permiso para aceptar conexiones.
- En una dirección `http://` que no es `localhost`, el navegador bloquea `navigator.clipboard`. El botón Copiar deja el texto seleccionado.
- Si no hay servidor, Jugar sigue funcionando contra 3 NPC sin conexión.

## Etapa B: servidor en internet
Sirve para jugar con cualquiera, en cualquier lugar.
- **Hecho así:** VPS propio con Docker. El mismo servidor de la etapa A entrega el juego y el WebSocket detrás de Caddy (HTTPS) en https://eclipsesoldiers.io. Pasos en `DESPLIEGUE.md`. Lo de abajo es el análisis original.
- El juego sigue en GitHub Pages. Pages solo entrega archivos: el servidor va en otro hosting, con HTTPS y `wss://`. Una página `https` no puede abrir `ws://`.
- El juego se compila con `VITE_SERVER_URL=wss://...` para saber a dónde conectarse.
- El servidor acepta solo conexiones cuyo `Origin` esté en `ALLOWED_ORIGINS` (el dominio de Pages).
- Dos caminos posibles. Compara precios y límites vigentes, y pregunta a Oscar antes de crear cuentas o pagar:
  1. Un servidor Node pequeño siempre encendido. Usa el mismo código de la etapa A. Evita planes que se duermen sin uso: la primera conexión tardaría mucho.
  2. Cloudflare Durable Objects, donde cada sala es un objeto con el id como nombre. Hay plan gratis con límites diarios, pero hay que adaptar la capa de red y medir el consumo, porque una partida activa mantiene la sala encendida.
- Elige una región cercana a los jugadores: la distancia al servidor es el retraso que se siente.

## Mensajes
JSON por WebSocket. Cada mensaje tiene `t` con su tipo.
- Navegador a servidor:
  - `hello`: versión del protocolo, id de sala, nombre, si crea o se une, y el token de reconexión si lo tiene.
  - `start`: solo el anfitrión, desde la sala de espera.
  - `in`: un `Input` numerado por cada paso de 1/60 s.
- Servidor a navegador:
  - `welcome`: lugar asignado, token de reconexión y direcciones de la red local.
  - `error`: sala inexistente, sala llena, partida empezada, id ocupado, versión distinta o mensaje inválido.
  - `lobby`: los 4 lugares (nombre, persona o NPC, conectado) y quién es anfitrión.
  - `start`: empezó la partida.
  - `snap`: estado oficial sin el mapa, número de paso, último `Input` aplicado de ese jugador y los eventos de cada paso.
- Crear y unirse son distintos: un id mal escrito da "no existe" en vez de crear una sala vacía.

## Reglas de la conexión
- El servidor manda. El navegador envía `Input` numerados y nunca posiciones, vida ni segundos.
- La simulación del servidor avanza a 60 pasos por segundo. Envía el estado 30 veces por segundo.
- El navegador mueve de inmediato a su propio soldado (y sus balas) con las mismas reglas: parte del último estado oficial y vuelve a aplicar sus `Input` aún sin confirmar. A los demás los dibuja unos 100 ms atrás, interpolando.
- Disparos, golpes y daño los decide el servidor. Los sonidos de las acciones propias (disparo, cambio, giro) suenan en cuanto se predicen.
- Los efectos, los sonidos y la lluvia son locales. Cada quien escucha su propia música.
- Valida cada mensaje: tamaño, tipo y cantidad por segundo. Hay máximo de salas.
- Si llegan `Input` más rápido de lo que se consumen, se descartan los más viejos. Si no llegan, se repite el movimiento unos pasos y luego el soldado se queda quieto.
- En línea la pausa abre el menú, pero la partida sigue.
- Si la pestaña estuvo oculta, al volver se salta al último estado oficial.
- Solo se entra desde la sala de espera: no se puede unir nadie a una partida empezada, salvo para reconectarse.

## Casos que hay que resolver
- El id no existe o la sala está llena: mensaje claro en el inicio.
- Alguien se desconecta: un NPC toma su lugar. Si vuelve en menos de 60 s con su token, recupera su soldado. El token se guarda en `sessionStorage`, así que recargar la página también reconecta.
- El anfitrión se va: la siguiente persona pasa a ser anfitriona.
- Dos personas con el mismo nombre: agregar un número.
- Versiones distintas del juego: pedir que recargue la página.
- Sala sin personas: se borra después de un minuto.
- Al terminar la partida, todos vuelven a la sala de espera y el anfitrión puede iniciar otra.

## Cómo probar
- Pruebas de Vitest para la sala (crear, unirse, llena, desconexión, reconexión, anfitrión) y un servidor real con dos clientes.
- `LAG_MS=100 npm run lan` agrega 100 ms de retraso para sentir la predicción y la interpolación.
- Dos navegadores, y una desconexión a media partida.
