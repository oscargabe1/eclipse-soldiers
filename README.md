# eclipse-soldiers

Juego de navegador: top-down shooter estilo king of the hill.

## Comandos
- `npm run dev`: desarrollo en el navegador. Para probar en línea, corre también `npm run server` en otra terminal.
- `npm run lan`: compila y arranca el servidor de salas para jugar con alguien en tu mismo Wi-Fi. La terminal muestra la dirección.
- `LAG_MS=100 npm run lan`: lo mismo, con 100 ms de retraso en cada sentido para probar.
- `npm run test` y `npm run build`.

- `docker compose up --build`: el juego y el servidor en Docker, en http://localhost:8787.

Detalles del multijugador en `docs/MULTIJUGADOR.md`. Despliegue en el VPS (https://eclipsesoldiers.io) en `docs/DESPLIEGUE.md`.
