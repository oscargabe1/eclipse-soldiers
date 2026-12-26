# Despliegue con Docker

Un solo contenedor (`game`) compila el juego y corre `server/main.ts`, que entrega los archivos y el WebSocket `/ws` en el puerto 8787.
En el VPS se agrega `caddy`, que recibe a los jugadores en 80/443, saca el certificado HTTPS solo y pasa todo a `game`.

```
Navegador ──https/wss──▶ Caddy (80/443) ──http/ws──▶ game (8787)
```

| Archivo | Para qué |
|---|---|
| `Dockerfile` | Receta de la imagen: `npm ci`, `npm run build`, arranca el servidor |
| `.dockerignore` | Lo que no se copia a la imagen |
| `docker-compose.yml` | Qué contenedores corren y con qué puertos. `caddy` solo con `--profile prod` |
| `Caddyfile` | Configuración de Caddy: dominio y a dónde mandar el tráfico |

## En tu Mac

```bash
docker compose up --build        # arranca (Ctrl+C para parar)
docker compose up --build -d     # arranca en segundo plano
docker compose logs -f game      # ver la terminal del servidor
docker compose down              # parar y borrar el contenedor
```

Abre http://localhost:8787. El enlace de invitar muestra la IP interna del contenedor (172.x): para jugar en tu Wi-Fi sigue usando `npm run lan`.

## VPS por primera vez

1. DNS (en Hostinger, zona DNS de eclipsesoldiers.io): registros `A` de `@` y `www` a `189.49.111.211`. Borra otros `A`/`AAAA` de `@` y `www` que apunten a otro lado.
   Comprueba desde tu Mac: `dig +short eclipsesoldiers.io` debe dar `189.49.111.211`.
2. Entra: `ssh oscargb@189.49.111.211`
3. Instala Docker (si no usaste el Administrador de Docker de Hostinger):
   ```bash
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker $USER   # luego sal (exit) y vuelve a entrar
   docker compose version          # comprueba
   ```
4. Firewall:
   ```bash
   sudo ufw allow OpenSSH && sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw enable
   ```
   Revisa también el firewall del panel de Hostinger, si está activo: 22, 80 y 443 abiertos.
5. Código y variables:
   ```bash
   git clone https://github.com/oscargabe1/eclipse-soldiers.git ~/eclipse-soldiers
   cd ~/eclipse-soldiers
   printf 'ALLOWED_ORIGINS=https://eclipsesoldiers.io\nTRUST_PROXY=1\n' > .env
   ```
6. Arranca: `docker compose --profile prod up -d --build`
7. Abre https://eclipsesoldiers.io. El primer arranque tarda unos segundos en sacar el certificado: `docker compose logs caddy`.

## Actualizar

```bash
ssh oscargb@189.49.111.211
cd ~/eclipse-soldiers
git pull
docker compose --profile prod up -d --build
```

Las partidas en curso se pierden al reiniciar (ver `MULTIJUGADOR.md`).

## Si algo falla

- `docker compose ps`: qué contenedores corren.
- `docker compose logs -f game` / `caddy`: errores.
- Sin certificado: el DNS aún no apunta al VPS o el puerto 80 está cerrado.
- El juego carga pero no entra a la sala: revisa `ALLOWED_ORIGINS` en `.env` (sin `/` al final).
- Limpiar imágenes viejas: `docker image prune -f`.
