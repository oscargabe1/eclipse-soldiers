/**
 * Servidor de salas: entrega el juego compilado (`dist/`) y recibe a los jugadores por WebSocket en `/ws`.
 *
 * Variables de entorno:
 * - PORT: puerto (8787).
 * - LAG_MS: retraso artificial en cada sentido, para probar (0).
 * - ALLOWED_ORIGINS: lista separada por comas de orígenes aceptados. Vacía = cualquiera (red local).
 * - STATIC=0: no entregar `dist/` (cuando el juego vive en otro lado).
 * - TRUST_PROXY=1: detrás de un proxy (Caddy), tomar la IP del jugador de `X-Forwarded-For`.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import arcosJson from '../public/assets/mapa-arcos.json';
import { MAX_CLIENT_MESSAGE, WS_PATH, parseClientMsg, type ServerMsg } from '../src/net/protocol';
import { TICK } from '../src/sim/config';
import { buildMap, type MapJson } from '../src/sim/map';
import { Rooms, type Member, type Peer, type Room } from './room';

const PORT = Number(process.env.PORT ?? 8787);
const LAG_MS = Number(process.env.LAG_MS ?? 0);
const ORIGINS = (process.env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const STATIC = process.env.STATIC !== '0';
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
/** Misma ruta que `base` en vite.config.ts. */
const BASE: string = '/';
const DIST = resolve(fileURLToPath(new URL('../dist', import.meta.url)));
const MAX_PER_IP = 16;
/** Mensajes por segundo por conexión (60 de `Input` más margen para ráfagas). */
const RATE = 150;

function lanAddresses(): string[] {
  return Object.values(networkInterfaces())
    .flat()
    .filter((a) => a && a.family === 'IPv4' && !a.internal)
    .map((a) => a!.address);
}

const lan = lanAddresses();
const rooms = new Rooms(buildMap(arcosJson as MapJson), lan);
const clock = () => performance.now() / 1000;
const later = (fn: () => void) => (LAG_MS > 0 ? setTimeout(fn, LAG_MS) : fn());

// --- Archivos del juego ---

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.ico': 'image/x-icon',
};

async function serveStatic(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://x');
  if (BASE !== '/' && (url.pathname === '/' || url.pathname === BASE.slice(0, -1))) {
    res.writeHead(302, { Location: BASE }).end();
    return;
  }
  if (!STATIC || !url.pathname.startsWith(BASE) || (req.method !== 'GET' && req.method !== 'HEAD')) {
    res.writeHead(404).end('No encontrado');
    return;
  }
  let rel: string;
  try {
    rel = decodeURIComponent(url.pathname.slice(BASE.length)) || 'index.html';
  } catch {
    res.writeHead(400).end();
    return;
  }
  const file = normalize(join(DIST, rel));
  if (file !== DIST && !file.startsWith(DIST + sep)) {
    res.writeHead(404).end('No encontrado');
    return;
  }
  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error('no es archivo');
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': body.length,
      'Cache-Control': rel === 'index.html' ? 'no-cache' : 'public, max-age=3600',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    const missing = rel === 'index.html';
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(missing ? 'Falta compilar el juego: corre "npm run lan".' : 'No encontrado');
  }
}

const http = createServer((req, res) => void serveStatic(req, res));

// --- Jugadores ---

const perIp = new Map<string, number>();

/** Detrás de Caddy todas las conexiones llegan desde el proxy: la IP real es la última de `X-Forwarded-For`. */
function clientIp(req: IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  const last = (Array.isArray(fwd) ? fwd.join(',') : fwd ?? '').split(',').pop()?.trim();
  return (TRUST_PROXY && last) || req.socket.remoteAddress || '';
}
const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_CLIENT_MESSAGE });

http.on('upgrade', (req, socket, head) => {
  const path = new URL(req.url ?? '/', 'http://x').pathname;
  const origin = req.headers.origin ?? '';
  const ip = clientIp(req);
  if (path !== WS_PATH || (ORIGINS.length && !ORIGINS.includes(origin)) || (perIp.get(ip) ?? 0) >= MAX_PER_IP) {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => connect(ws, ip));
});

function connect(ws: WebSocket, ip: string): void {
  perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
  let room: Room | null = null;
  let member: Member | null = null;
  let tokens = RATE;
  let refill = clock();
  const peer: Peer = {
    send: (data) => later(() => ws.readyState === ws.OPEN && ws.send(data)),
    close: () => ws.close(),
  };
  const fail = (code: ServerMsg & { t: 'error' }) => {
    peer.send(JSON.stringify(code));
    later(() => ws.close());
  };

  ws.on('message', (data, binary) => {
    // Límite de mensajes por segundo.
    const now = clock();
    tokens = Math.min(RATE, tokens + (now - refill) * RATE);
    refill = now;
    if (--tokens < 0 || binary) {
      ws.close(1008, 'demasiados mensajes');
      return;
    }
    const msg = parseClientMsg(data.toString());
    later(() => {
      if (ws.readyState !== ws.OPEN) return;
      if (!msg) return fail({ t: 'error', code: 'bad' });
      if (!member) {
        if (msg.t !== 'hello') return fail({ t: 'error', code: 'bad' });
        const r = rooms.hello(peer, msg, clock());
        if (typeof r === 'string') return fail({ t: 'error', code: r });
        room = r.room;
        member = r.member;
        return;
      }
      if (msg.t !== 'hello') room!.onMessage(member, msg);
    });
  });

  ws.on('close', () => {
    perIp.set(ip, (perIp.get(ip) ?? 1) - 1);
    if (perIp.get(ip)! <= 0) perIp.delete(ip);
    // Con retraso artificial, el cierre también llega tarde.
    later(() => {
      if (room && member) room.drop(member, peer, clock());
    });
  });
  ws.on('error', () => ws.close());
}

// --- Bucle de 60 pasos por segundo ---

let last = clock();
let acc = 0;
setInterval(() => {
  const now = clock();
  acc = Math.min(acc + now - last, 0.25);
  last = now;
  while (acc >= TICK) {
    acc -= TICK;
    rooms.tick(clock());
  }
}, 4);

http.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor de Eclipse Soldiers en el puerto ${PORT}${LAG_MS ? ` (retraso de prueba: ${LAG_MS} ms)` : ''}`);
  console.log(`  En esta computadora: http://localhost:${PORT}${BASE}`);
  for (const ip of lan) console.log(`  En tu Wi-Fi:         http://${ip}:${PORT}${BASE}`);
  if (!STATIC) console.log('  (sin archivos del juego: solo WebSocket en ' + WS_PATH + ')');
});
