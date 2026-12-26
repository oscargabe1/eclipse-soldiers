# Imagen del juego: compila el frontend (dist/) y arranca el servidor de salas,
# que entrega dist/ y el WebSocket /ws en el mismo puerto.
FROM node:22-alpine

WORKDIR /app

# Primero solo las dependencias: Docker reutiliza esta capa si package*.json no cambia.
COPY package.json package-lock.json ./
RUN npm ci

# Luego el código, y la compilación.
COPY . .
RUN npm run build

ENV PORT=8787
EXPOSE 8787
USER node
# tsx corre el servidor TypeScript directo, igual que `npm run server`.
CMD ["node_modules/.bin/tsx", "server/main.ts"]
