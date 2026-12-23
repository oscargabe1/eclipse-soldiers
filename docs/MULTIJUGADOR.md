# Multijugador: plan

No es parte del MVP. Empieza cuando la partida contra NPC esté terminada y le guste a Oscar.

## Qué va a poder hacer Oscar
Abre el juego, comparte su id o un enlace con el id, la otra persona lo abre en su navegador y aparece en su sala de espera. La otra persona no instala nada. Los lugares vacíos los ocupan NPC, hasta completar 4.

## Por qué hace falta un servidor
El id por sí solo no conecta dos computadoras. Hace falta un programa que los dos navegadores puedan encontrar: recibe a cada persona, la pone en la sala de su id y lleva la partida oficial. Ese programa corre las mismas reglas de `src/sim/`.

## Etapa A: servidor en la computadora de Oscar
Sirve para jugar con alguien en el mismo Wi-Fi, sin contratar nada.
- `server/`: Node y WebSocket (paquete `ws`). Un mapa de salas por id, y cada sala corre una simulación.
- El servidor también entrega el juego ya compilado (`dist/`), para que haya una sola dirección que abrir.
- La otra persona abre `http://IP-DE-OSCAR:PUERTO/#ID`. macOS puede pedir permiso para aceptar conexiones.
- En una dirección `http://` que no es `localhost`, el navegador bloquea `navigator.clipboard`. El botón Copiar necesita una alternativa: seleccionar el texto.

## Etapa B: servidor en internet
Sirve para jugar con cualquiera, en cualquier lugar.
- El juego y el servidor se suben a un hosting con HTTPS y `wss://`. El id en el enlace funciona igual.
- Dos caminos posibles. Compara precios y límites vigentes, y pregunta a Oscar antes de crear cuentas o pagar:
  1. Un servidor Node pequeño siempre encendido. Usa el mismo código de la etapa A.
  2. Cloudflare Durable Objects, donde cada sala es un objeto con el id como nombre. Hay plan gratis con límites diarios, pero hay que adaptar la capa de red y medir el consumo, porque una partida activa mantiene la sala encendida.
- Elige una región cercana a los jugadores: la distancia al servidor es el retraso que se siente.

## Reglas de la conexión
- El servidor manda. El navegador envía `Input` numerados y nunca posiciones, vida ni segundos.
- La simulación del servidor avanza a 60 pasos por segundo. Envía el estado unas 20 a 30 veces por segundo.
- El navegador mueve de inmediato a su propio soldado con las mismas reglas y corrige cuando llega el estado oficial. A los demás los dibuja unos 100 ms atrás, interpolando.
- Disparos, golpes y daño los decide el servidor.
- Los efectos, los sonidos y la lluvia son locales. Cada quien escucha su propia música.
- Valida cada mensaje: tamaño, tipo y cantidad por segundo.
- Con más de una persona en la sala, la pausa abre el menú, pero la partida sigue.

## Casos que hay que resolver
- El id no existe o la sala está llena: mensaje claro y botón para volver.
- Alguien se desconecta: un NPC toma su lugar. Si vuelve en menos de 60 s, recupera su soldado.
- El anfitrión se va: la siguiente persona pasa a ser anfitriona.
- Dos personas con el mismo nombre: agregar un número.
- Versiones distintas del juego: pedir que recargue la página.
- Sala sin personas: se borra después de un minuto.
