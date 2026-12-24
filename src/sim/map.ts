import { HILL_RADIUS, UNIT, WORLD_H, WORLD_W } from './config';
import type { GameMap } from './types';

/** Formato de `public/assets/mapa-*.json`: unidades con y hacia arriba y origen en la colina. */
export interface MapJson {
  nombre: string;
  radioColinaPx?: number;
  barreras: number[][];
  barriles: number[][];
  reapariciones: number[][];
}

const toX = (u: number) => WORLD_W / 2 + u * UNIT;
const toY = (v: number) => WORLD_H / 2 - v * UNIT;

function num(row: number[], i: number): number {
  const v = row[i];
  if (v === undefined) throw new Error(`Mapa: falta el valor ${i} en ${JSON.stringify(row)}`);
  return v;
}

/** Convierte el JSON del mapa a píxeles del mundo (y invertida). */
export function buildMap(json: MapJson): GameMap {
  return {
    name: json.nombre,
    width: WORLD_W,
    height: WORLD_H,
    hillX: WORLD_W / 2,
    hillY: WORLD_H / 2,
    hillRadius: json.radioColinaPx ?? HILL_RADIUS,
    boxes: json.barreras.map((b) => {
      const a = num(b, 2);
      return {
        x: toX(num(b, 0)),
        y: toY(num(b, 1)),
        // ángulo antihorario con y hacia arriba: en pantalla el seno se invierte
        c: Math.cos(a),
        s: -Math.sin(a),
        halfU: (num(b, 3) * UNIT) / 2,
        halfV: (num(b, 4) * UNIT) / 2,
      };
    }),
    circles: json.barriles.map((b) => ({ x: toX(num(b, 0)), y: toY(num(b, 1)), r: num(b, 2) * UNIT })),
    spawns: json.reapariciones.map((p) => ({ x: toX(num(p, 0)), y: toY(num(p, 1)) })),
  };
}
