// Extracts real mapped public transit stops and connected route corridors from
// public/data/net/routes.json into a compact bundle for mobile.
// Only mapped OpenStreetMap stops with real positions and street names are used.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const sourcePath = resolve(process.env.GARUA_PAGES_BASE ?? resolve(root, 'public'), 'data/net/routes.json');
const outPath = resolve(root, 'src/mobile/transit/stops.json');

const raw = JSON.parse(readFileSync(sourcePath, 'utf8'));
const byId = new Map(raw.stops.map(s => [s.id, s]));
const lineById = new Map(raw.lines.map(l => [l.id, l]));

// Four curated real-stop corridors in Miraflores and adjacent avenues, each built
// strictly from ordered mapped stops along a real connected line in routes.json.
// A stop is named by its cross street and place, because its number changes with every bake of the map.
const definitions = [
  {
    id: 'R1',
    sourceLine: 'C1',
    color: '#F2A900',
    accent: '#1F6F8B',
    name: ['Diagonal – 28 de Julio – Armendáriz', 'Diagonal – 28 de Julio – Armendáriz'],
    board: 'R1 · 28 JULIO',
    fare: 3,
    bonus: 28,
    stops: [
      ['Berlín', -264, 94], ['San Martín', -449, 421], ['José Larco', -98, 601],
      ['San Ignacio de Loyola', 206, 1379], ['Malecón Armendáriz', 376, 1512],
    ],
  },
  {
    id: 'R2',
    sourceLine: 'C1',
    color: '#0E8A7D',
    accent: '#F2A900',
    name: ['Reducto – Larco – Arequipa', 'Reducto – Larco – Arequipa'],
    board: 'R2 · AREQUIPA',
    fare: 3,
    bonus: 30,
    stops: [
      ['Leonidas Avendaño', 590, 1030], ['La Paz', 235, 724], ['Alfredo Benavides', -53, 376],
      ['Manuel Bonilla', -10, -141], ['Contralmirante Montero', -142, -1062],
    ],
  },
  {
    id: 'R3',
    sourceLine: 'R12',
    color: '#B23A48',
    accent: '#F6C244',
    name: ['Arequipa – Diagonal – Benavides', 'Arequipa – Diagonal – Benavides'],
    board: 'R3 · BENAVIDES',
    fare: 3,
    bonus: 28,
    stops: [
      ['Ayacucho', -174, -1103], ['Angamos Este', -135, -879], ['2 de Mayo', -53, -408],
      ['Berlín', -264, 94], ['José Larco', -81, 349],
    ],
  },
  {
    id: 'R4',
    sourceLine: 'R4',
    color: '#D97706',
    accent: '#1E3A5F',
    name: ['José Pardo – Del Ejército', 'José Pardo – Del Ejército'],
    board: 'R4 · PARDO',
    fare: 3,
    bonus: 32,
    stops: [
      ['Independencia', -416, -266], ['Plaza Morales Barros', -1172, -267], ['Plaza Centroamérica', -1476, -269],
      ['Manuel Tovar', -1741, -491], ['José Toribio Polo', -2048, -803],
    ],
  },
];

const routes = definitions.map(def => {
  const line = lineById.get(def.sourceLine);
  if (!line) throw new Error(`Missing source line ${def.sourceLine}`);
  const lineOrder = line.stops.map(([id]) => id);
  let lastOrder = -1;
  const stops = def.stops.map(([name, x, z], idx) => {
    const st = lineOrder.map(id => byId.get(id)).find(s => s?.mapped && s.name === name && Math.hypot(s.pos[0] - x, s.pos[2] - z) < 40);
    if (!st) throw new Error(`No mapped stop ${name} near ${x}, ${z} on source line ${def.sourceLine} (${def.id})`);
    const order = lineOrder.indexOf(st.id);
    if (order <= lastOrder) throw new Error(`Stop ${name} is out of sequence on ${def.sourceLine}`);
    lastOrder = order;
    return {
      id: st.id,
      name: st.name,
      street: st.street,
      x: Number(st.pos[0].toFixed(2)),
      y: Number(st.pos[1].toFixed(2)),
      z: Number(st.pos[2].toFixed(2)),
      yaw: Number(st.yaw.toFixed(3)),
      shelter: Boolean(st.shelter),
      // Deterministic rider counts (2..4 on pickup stops, final stop is terminal drop-off + 1 rider).
      waiters: idx === def.stops.length - 1 ? 0 : 2 + ((st.id + idx) % 3),
    };
  });
  let length = 0;
  for (let i = 1; i < stops.length; i++) {
    length += Math.hypot(stops[i].x - stops[i - 1].x, stops[i].z - stops[i - 1].z);
  }
  return {
    id: def.id,
    sourceLine: def.sourceLine,
    color: def.color,
    accent: def.accent,
    name: def.name,
    board: def.board,
    fare: def.fare,
    bonus: def.bonus,
    length: Math.round(length),
    stops,
  };
});

const payload = {
  version: 1,
  sourceBuild: raw.build ?? 'unknown',
  note: 'Curated mobile combi shift corridors built strictly from mapped OpenStreetMap stops in garua-pages/dist/data/net/routes.json.',
  routes,
};

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(payload, null, 2) + '\n');
console.log(`Wrote ${routes.length} combi routes (${routes.reduce((n, r) => n + r.stops.length, 0)} mapped stops) to ${outPath}`);
