// Todos los valores ajustables del SPEC en un solo lugar.

export const TICK = 1 / 60;
/** Tolerancia para comparar relojes que suman pasos de 1/60 s. */
export const EPS = 1e-6;

export const WORLD_W = 1536;
export const WORLD_H = 960;
/** Margen que la cámara puede asomarse fuera del área jugable. */
export const EDGE = 100;
/** 1 unidad del JSON del mapa en píxeles. */
export const UNIT = 32;

// Reglas
export const LIFE = 5;
export const GOAL = 60;
export const RESPAWN_TIME = 3;
export const HEAL_TIME = 3;
export const HILL_RADIUS = 125;

// Movimiento y choques
export const PLAYER_SPEED = 95;
export const NPC_SPEED = 82;
export const HITBOX_RADIUS = 23;
export const HITBOX_BACK = 3;
export const BODY_RADIUS = 14;
/** Distancia mínima del centro del soldado al límite del área jugable. */
export const RIM_MARGIN = 20;
export const SEPARATION = 36;

// Escudo
export const SHIELD_RADIUS = 51.8;
/** Banda del borde del escudo donde se detienen las balas (desde R - inner hasta R + outer). */
export const SHIELD_BAND_INNER = 6;
export const SHIELD_BAND_OUTER = 3;
/** Distancia al centro para considerar que la bala ya salió del escudo de quien la disparó. */
export const SHIELD_EXIT = SHIELD_RADIUS + 6;

// Balas
export const BULLET_SPEED = 330;
export const BULLET_BOUNCES = 2;
export const BULLET_SUBSTEPS = 4;
export const BULLET_RADIUS = 2;
export const FIRE_RATE = 0.15;
/** Punta del rifle relativa al centro: adelante y a la derecha. */
export const MUZZLE_FORWARD = 46;
export const MUZZLE_SIDE = 8.6;

// Recargas
export const SWAP_COOLDOWN = 1.5;
export const SPIN_COOLDOWN = 3;
export const SPIN_DURATION = 0.28;

// Golpe
export const MELEE_REACH = 88;
export const MELEE_ARC = Math.PI / 3; // 60 grados a cada lado
export const MELEE_HIT_AT = 0.1;
export const MELEE_WINDOW_END = 0.3;
export const MELEE_COOLDOWN = 0.55;
export const PUSH_DISTANCE = 160;
export const PUSH_DECAY = 4.5;
export const PUSH_SPEED = PUSH_DISTANCE * PUSH_DECAY; // 720 px/s
export const PUSH_WALL_KEEP = 0.35;
/** Arriba de esta velocidad el soldado se considera en vuelo: no camina, no dispara, no golpea. */
export const FLYING_SPEED = 70;
export const PUSH_STOP_SPEED = 8;

// Reaparición
export const SPAWN_FREE_DISTANCE = 260;

// NPC
export const NPC_SIGHT = 430;
export const NPC_TURN_RATE = 5;
export const NPC_AIM_ERROR = 0.2;
/** Probabilidad de elegir un destino dentro de la colina. */
export const NPC_HILL_CHANCE = 0.65;
/** Radio dentro de la colina donde eligen su destino. */
export const NPC_HILL_SPREAD = 95;
export const NPC_ARRIVE = 26;
export const NPC_REST_MIN = 0.6;
export const NPC_REST_MAX = 2.6;
export const NPC_RETARGET_MIN = 5;
export const NPC_RETARGET_MAX = 10;
/** Cada cuánto revisan a quién apuntar. */
export const NPC_LOOK_EVERY = 0.3;
export const NPC_FIRE_MIN = 0.5;
export const NPC_FIRE_MAX = 1.4;
/** Solo disparan si su mira está a menos de este ángulo del objetivo. */
export const NPC_FIRE_CONE = 0.25;
/** Probabilidad de cambiar al color que sí entra en el escudo de enfrente. */
export const NPC_SWAP_CHANCE = 0.6;
export const NPC_MELEE_RANGE = 80;
/** Golpes por segundo, en promedio, cuando alguien está cerca. */
export const NPC_MELEE_RATE = 3;
export const NPC_MELEE_PAUSE = 1.6;
/** Giros del escudo por segundo, en promedio, mientras pelean. */
export const NPC_SPIN_RATE = 0.12;

// Jugadores: lugar, sprite y color de marcador.
export interface PlayerSlot {
  sprite: string;
  color: string;
}
export const PLAYER_SLOTS: readonly PlayerSlot[] = [
  { sprite: 'soldado-mostaza', color: '#d9ae55' },
  { sprite: 'soldado-azul', color: '#9bbbe0' },
  { sprite: 'soldado-vino', color: '#d9788a' },
  { sprite: 'soldado-agua', color: '#86c6a2' },
];

/** Nombres de NPC. Cada sala sortea los suyos sin repetir. */
export const NPC_NAMES: readonly string[] = ['Ghost', 'Viper', 'Noob', 'Smoke', 'Falcon', 'Lobo', 'Jeff', 'Charlie', 'Rambo', 'Arnie'];

// Colores de bala y escudo
export interface Palette {
  core: string;
  shade: string;
  rim: string;
}
export const WHITE: Palette = { core: '#ffffff', shade: '#a9c6d8', rim: '#53c8ff' };
export const BLACK: Palette = { core: '#0b080c', shade: '#4a3238', rim: '#ff3a20' };
export const ACCENT = '#f0a92c';

// Ambiente
export interface Ambience {
  image: string;
  drops: number;
  splashes: number;
  dropVX: number;
  dropVY: number;
  opacity: number;
  tone: string;
}
export const AMBIENCES = {
  tormenta: { image: 'arena-arcos', drops: 170, splashes: 70, dropVX: -190, dropVY: 620, opacity: 0.42, tone: '#cdd3e4' },
  lluvia: { image: 'arena-arcos-lluvia', drops: 80, splashes: 34, dropVX: -90, dropVY: 470, opacity: 0.36, tone: '#dfe3f0' },
  noche: { image: 'arena-arcos-noche', drops: 0, splashes: 0, dropVX: 0, dropVY: 0, opacity: 0, tone: '#f4f4fb' },
} as const satisfies Record<string, Ambience>;
export const AMBIENCE: keyof typeof AMBIENCES = 'tormenta';

// Cámara
export const PIXEL_SCALE = 2;
export const CAMERA_FOLLOW = 9;

// Celular y tableta (docs/MOVIL.md). Solo los usa la entrada táctil y su dibujo: no son reglas.
// Las medidas van en px de CSS para una pantalla horizontal de 390 px de alto y se multiplican
// por clamp(alto / 390, scaleMin, scaleMax).
export const TOUCH = {
  /** Acomodo de los botones. Solo existe A (Arco). */
  layout: 'A',
  /** Px del juego que se ven de alto en modo táctil. */
  view: 360,
  baseHeight: 390,
  scaleMin: 0.84,
  scaleMax: 1.2,
  stickRadius: 58,
  knobRadius: 25,
  /** Separación de las palancas a la orilla, después del área segura. */
  margin: 22,
  /** Distancia del centro de la palanca derecha al centro de cada botón. */
  orbit: 104,
  /** Ángulo desde el centro de la palanca derecha (0 = derecha, 90 = arriba) y radio de cada botón. */
  buttons: {
    swap: { angle: 177, radius: 30 },
    spin: { angle: 132, radius: 28 },
    melee: { angle: 87, radius: 28 },
  },
  /** Botón de pausa: no se escala. */
  pauseRadius: 19,
  /** Zona táctil extra alrededor de los botones y de la palanca derecha. */
  hitButton: 9,
  hitRightStick: 26,
  /** Zonas muertas, en fracción del radio. */
  deadMove: 0.22,
  deadAim: 0.3,
  /** La palanca izquierda nace en el 45% izquierdo y por debajo del 28% superior. */
  moveZoneRight: 0.45,
  moveZoneTop: 0.28,
  /** Un disparo cada tantos segundos mientras se apunta con la palanca derecha. */
  fireEvery: 0.25,
  /** Opacidad de las palancas en reposo; en uso sube a ×1.35 y los botones van a +0.2. */
  opacity: 0.55,
  /** Largo de la línea de puntos al apuntar, en px del juego. */
  aimLine: 230,
  /** Vibración al tocar un botón, en ms. */
  vibrate: 14,
} as const;
