# Cómo empezar

Los comandos van en la app Terminal de tu Mac.

## 1. Poner los archivos en tu proyecto
Descarga `eclipse-soldiers-inicio.zip`. Si Safari lo descomprime solo, usa la segunda opción.

Con el .zip en Descargas:
```bash
cd ~/proyectos/eclipse-soldiers
unzip -n ~/Downloads/eclipse-soldiers-inicio.zip
```

Si ya quedó como carpeta en Descargas:
```bash
rsync -a --ignore-existing ~/Downloads/eclipse-soldiers-inicio/ ~/proyectos/eclipse-soldiers/
```

Ninguna de las dos reemplaza archivos que ya tengas, así que tus canciones no se tocan.

Si ya habías descomprimido ahí un paquete anterior, borra antes `CLAUDE.md`, `PROMPT.md`, `docs`, `public`, `referencia`, `herramientas` y `alternativas`, para que no se mezclen versiones. No borres `assets`.

## 2. Revisar lo que hace falta instalado
```bash
node --version
claude --version
```
- **Node:** 22.12 o más nuevo. Si no lo tienes, instala la versión LTS de https://nodejs.org
- **Claude Code:** si no lo tienes, sigue https://code.claude.com/docs/en/quickstart

## 3. Abrir Claude Code
```bash
cd ~/proyectos/eclipse-soldiers
claude
```
Pega el mensaje 1. Cuando el resultado te guste, pega el siguiente. Juega un rato entre una etapa y otra: es el mejor momento para pedir cambios.

---

## Mensaje 1: base jugable

> Lee CLAUDE.md, docs/SPEC.md y docs/MULTIJUGADOR.md completos, y revisa referencia/demo/index.html. Vamos a construir el MVP por etapas.
>
> Primero revisa qué hay ya en esta carpeta. No borres, muevas ni renombres nada, en especial assets/audio/songs. Si algún archivo mío choca con lo que pide el SPEC, dime antes de seguir. Si la carpeta no usa Git, inícialo y guarda un primer commit. Antes de incluir las canciones en Git, dime cuánto pesan.
>
> Etapa 1: crea el proyecto con Vite y TypeScript en esta misma carpeta. Implementa la simulación (movimiento, choques, balas con rebote, escudo de dos mitades, cambio de munición, giro del escudo, golpe con empuje, vida y su recuperación, muerte y reaparición) con pruebas en Vitest. Después dibuja el mapa Arcos y a los soldados a pantalla completa con la cámara que sigue al jugador. Los otros 3 soldados pueden quedarse quietos por ahora.
>
> Antes de escribir código, muéstrame un plan corto. Al terminar, haz un commit, dime cómo correrlo y qué criterios de aceptación del SPEC ya se cumplen.

## Mensaje 2: partida completa

> Etapa 2: agrega el conteo de segundos en la colina con la pausa cuando hay dos o más, los 3 NPC, el marcador pequeño y el de Tab, el final a los 60 segundos y las pantallas de inicio, sala de espera, pausa y fin de partida, como dice docs/SPEC.md. Corre las pruebas y simula varias partidas completas sin dibujar para confirmar que siempre terminan. Al terminar, haz un commit.

## Mensaje 3: efectos, sonidos, música y tormenta

> Etapa 3: agrega los efectos visuales de la demo (destellos, explosión al morir, tinte rojo, animación del giro del escudo, temblor de cámara), la tormenta, los sonidos y la música en secuencia desde assets/audio/songs, como dice la sección 11 de docs/SPEC.md. Compáralo lado a lado con referencia/demo, mide los cuadros por segundo y recorre todos los criterios de aceptación. Dime cuáles pasan, cuáles no y qué valores conviene ajustar. Al terminar, haz un commit.

## Mensaje 4: multijugador en el mismo Wi-Fi (cuando el MVP te guste)

> Lee docs/MULTIJUGADOR.md y construye la etapa A: un servidor en mi computadora con salas por id, para jugar con otra persona en mi mismo Wi-Fi. Primero muéstrame un plan corto. Prueba con dos navegadores, con retraso simulado de 100 ms y con una desconexión a media partida. Al terminar, haz un commit y dime qué enlace tengo que compartir.

## Mensaje 5: multijugador por internet

> Vamos con la etapa B de docs/MULTIJUGADOR.md. Compara las opciones de hosting con sus precios y límites de hoy, recomiéndame una y espera mi respuesta antes de crear cuentas, pagar o subir algo.
